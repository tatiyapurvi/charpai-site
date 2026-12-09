// Variation 06: flying through pleated walls. Walls of pictures stand one behind another, each a flat grid
// that fills the screen where it rests. Scrolling flies you towards them, and as you come close each wall
// folds open like a folding screen: its columns fold up like an accordion towards the left and right edges,
// the middle opens, and you pass through, to the next wall behind. Every other wall folds the other way,
// its rows up and down to the top and bottom edges (the `alternate` setting).
//
// Pleats works out where every wall and every panel of it is; the stage draws them on the shared scene
// (js/scene.js), one plane per picture, each lit by its panel's angle (TSL).

import { createScene, THREE, TSL, cover, cropTo } from './scene.js';
import { DEG, mod, seeded, shuffle, smooth } from './utils.js';
import { View } from './view.js';

const { uniform } = TSL;

// At most this many walls drawn at once, columns (the setting's 8) and rows in a wall
const MAX_WALLS = 5;
const MAX_COLUMNS = 8;
const MAX_ROWS = 8;

export async function createStage(canvas, images) {
	const scene = await createScene(canvas, images);
	const plane = new THREE.PlaneGeometry(1, 1);

	return {
		...scene.stage,

		// A picture showing image `index`
		picture(index) {
			const map = scene.textures[index];
			const at = {
				// the part of the image it shows (object-fit: cover)
				crop: uniform(new THREE.Vector2(1, 1)),
				// how lit its panel is (by its angle) and how far out of the dark it is, together
				shade: uniform(1),
			};
			// Both sides: a panel folded nearly edge-on can turn its back a little to the camera
			const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
			material.colorNode = cover(map, at.crop).rgb.mul(at.shade);
			// a plain mesh, placed by its position, turn and scale
			return { mesh: scene.add(material, plane, { placed: true }), at, ratio: map.image.width / map.image.height };
		},

		// The camera for this frame, `far` px deep, at the perspective origin
		aim(perspective, originX, originY, far) {
			scene.aim({ perspective, originX, originY, far: perspective + far + 100 });
		},

		// turn: radians about the vertical axis (positive: its right side away from the camera); tilt: about
		// the horizontal one (positive: its top towards the camera)
		place(pic, { x, y, z, turn = 0, tilt = 0, width, height, ratio, shade }) {
			pic.mesh.position.set(x, y, z);
			pic.mesh.rotation.set(tilt, turn, 0);
			pic.mesh.scale.set(width, height, 1);
			cropTo(pic.at.crop.value, ratio, pic.ratio);
			pic.at.shade.value = shade;
			pic.mesh.visible = true;
		},
	};
}

// The images for the slots: every image the same number of times, shuffled (the same way every time), with
// no image next to itself across or down a wall
const hang = (count) => {
	const size = MAX_COLUMNS * MAX_ROWS;
	const total = MAX_WALLS * size;
	const random = seeded(11);
	const list = shuffle(
		Array.from({ length: total }, (_, i) => i % count),
		random,
	);
	for (let pass = 0; pass < 6; pass++) {
		for (let i = 0; i < total; i++) {
			const inWall = i % size;
			const left = inWall % MAX_COLUMNS ? list[i - 1] : -1;
			const up = inWall >= MAX_COLUMNS ? list[i - MAX_COLUMNS] : -1;
			if (list[i] !== left && list[i] !== up) continue;
			const j = Math.floor(random() * total);
			[list[i], list[j]] = [list[j], list[i]];
		}
	}
	return list;
};

// The walls: wall n (an integer, unbounded both ways) rests where pictures are drawn at their own size,
// `perspective` px from the camera, when the scroll has moved n walls; the others stand `spacing` behind
// one another. Wall n is drawn by slot n mod MAX_WALLS.
export class Pleats extends View {
	// count: how many images there are; stage: this file's; live: the settings as they're drawn (eased by
	// js/demo.js)
	constructor(count, stage, live) {
		super(stage, live);
		const images = hang(count);
		const size = MAX_COLUMNS * MAX_ROWS;
		this.slots = Array.from({ length: MAX_WALLS }, (_, w) =>
			Array.from({ length: size }, (_, i) => stage.picture(images[w * size + i])),
		);
		this.pictures = this.slots.flat();
		this.resize();
	}

	// progress: how many walls the scroll has moved, as a float, unbounded in both directions
	render(progress) {
		// Nothing to draw when the scroll, the settings and the pointer haven't moved since the last frame
		if (!this.changed(progress)) return;
		const S = this.live;
		const { vw, vh, pointer } = this;

		const perspective = S.perspective;
		const spacing = (S.spacing / 100) * perspective;
		const walls = Math.min(MAX_WALLS - 1, Math.round(S.walls));
		const far = perspective + walls * spacing;
		// Columns: an even number, half folding to each side; fewer on a portrait screen. Each picture has the
		// chosen ratio; as many rows as fill the screen's height, the grid centred.
		const columns = Math.min(MAX_COLUMNS, Math.max(2, 2 * Math.round((S.columns * Math.min(1, (vw / vh) * 1.4)) / 2)));
		const width = vw / columns;
		const height = width / S.ratio;
		const rows = Math.min(MAX_ROWS, Math.ceil(vh / height));
		const gap = (S.gap / 100) * width;
		const fold = S.angle * DEG;
		const light = S.light / 100;
		// the faster the scroll, the further every wall opens (`speedFold` of the way at full speed)
		const rush = (S.speedFold / 100) * this.pace;

		this.stage.aim(perspective, S.originX + pointer.x * S.follow, S.originY + pointer.y * S.follow, far);

		// from the wall the camera is passing through to the farthest
		const first = Math.floor(progress - perspective / spacing);
		const last = Math.floor(progress + walls);
		for (let n = first; n <= last; n++) {
			// px from the camera to the wall
			const distance = perspective + (n - progress) * spacing;
			if (distance <= 1) continue;
			const slot = this.slots[mod(n, MAX_WALLS)];
			// How open it is: flat until `opens` (of the perspective) away, fully open by `open`
			const open = Math.max(1 - smooth((S.open / 100) * perspective, (S.opens / 100) * perspective, distance), rush);
			const angle = open * fold;
			// out of the dark over the farthest wall's spacing
			const shown = 1 - smooth(far - spacing, far, distance);
			if (shown <= 0.001) continue;
			const z = perspective - distance;

			// Which way it folds: sideways, its columns to the left and right edges; or, every other wall with
			// `alternate` on, up and down, its rows to the top and bottom (an even number of them, so the
			// middle opens between two rows). `lines` panels along that way, each `size` px, the two halves
			// folding from the edges, `reach` px either side of the middle.
			const upright = S.alternate >= 0.5 && mod(n, 2) === 1;
			const lines = upright ? Math.min(MAX_ROWS, 2 * Math.ceil(rows / 2)) : columns;
			const size = upright ? height : width;
			const reach = (lines * size) / 2;

			for (let side = 0; side < 2; side++) {
				// first half: from the left (or bottom) edge in; second half: from the right (or top) edge in
				const inward = side ? -1 : 1;
				for (let k = 0; k < lines / 2; k++) {
					// Panel k from the edge goes back (even) or forward (odd): an accordion. Even panels lean
					// away towards the middle, odd ones towards you.
					const along = inward * ((k + 0.5) * size * Math.cos(angle) - reach);
					const depth = -0.5 * size * Math.sin(angle);
					const turn = inward * (k % 2 === 0 ? angle : -angle);
					// Lit from in front, from the right (or from above): turned towards the light lighter, away darker
					const lit = Math.cos(turn - 0.6) / Math.cos(0.6);
					const shade = Math.max(0.1, Math.min(1.2, 1 - light * (1 - lit))) * shown;
					// the pictures of that panel: down a column, or along a row
					const line = side ? lines - 1 - k : k;
					for (let i = 0; i < (upright ? columns : rows); i++) {
						const column = upright ? i : line;
						const row = upright ? lines - 1 - line : i;
						this.place(slot[row * MAX_COLUMNS + column], {
							x: upright ? (column - (columns - 1) / 2) * width : along,
							y: upright ? along : (rows / 2 - row - 0.5) * height,
							z: z + depth,
							turn: upright ? 0 : turn,
							tilt: upright ? -turn : 0,
							width: width - gap,
							height: height - gap,
							ratio: (width - gap) / (height - gap),
							shade,
						});
					}
				}
			}
		}
		this.sweep(this.pictures);

		this.stage.render();
	}
}
