// Variation 10: easels. A long open gallery hall, its pictures standing free across the floor in staggered
// rows, each on its own glass panel set in a concrete block, at eye level, all facing you, after Lina Bo
// Bardi's crystal easels at MASP. Scrolling walks you in among them, down an aisle, the rows passing on
// both sides. The glass catches the light at its edges, the polished floor reflects what stands on it, long
// lights cross the ceiling, and the hall fades into the dark ahead. The pointer turns your head a little.
//
// Easels places every row as the walk goes on; the stage draws the hall and, for each easel, its picture,
// glass, block and their reflections, on the shared scene (js/scene.js), lit and faded in TSL.

import { createScene, THREE, TSL, cover, cropTo } from './scene.js';
import { DEG, hash, mod, shuffled, smooth } from './utils.js';
import { View } from './view.js';

const { uniform, uv, vec3, float, positionWorld, normalLocal, normalize, dot, max, mix, smoothstep, min } = TSL;

// At most this many rows held at once, and easels in a row
const ROW_SLOTS = 14;
const MAX_COLUMNS = 8;
// The nearest the camera sees, px (it passes the easels a little way off)
const NEAR = 10;
// The light on the blocks, from in front, up and to the right
const LIGHT = new THREE.Vector3(0.35, 0.7, 0.6).normalize();

export async function createStage(canvas, images) {
	const scene = await createScene(canvas, images);
	scene.camera.near = NEAR;
	const plane = new THREE.PlaneGeometry(1, 1);
	const box = new THREE.BoxGeometry(1, 1, 1);

	// Shared, set every frame: the camera's depth, where the hall fades into the dark (from `near` to `far`
	// px from the camera, by `darkness`), the floor's height, and how strongly it reflects
	const shared = {
		camera: uniform(0),
		near: uniform(1),
		far: uniform(2),
		darkness: uniform(0.8),
		floor: uniform(0),
		reflection: uniform(0.45),
		glass: uniform(0.6),
	};
	// How lit a point of the hall is: darker the further from the camera, in linear light
	const fog = () => {
		const away = shared.camera.sub(positionWorld.z);
		const t = smoothstep(shared.near, shared.far, away);
		return float(1).sub(shared.darkness.mul(t)).pow(2.2).mul(float(1).sub(smoothstep(shared.far.mul(0.92), shared.far, away)));
	};
	// plain meshes, placed by their position, turn and scale
	const mesh = (material, geometry = plane) => scene.add(material, geometry, { placed: true });

	// The hall: floor (dark and polished: see-through enough to show the reflections under it), ceiling and
	// walls, long planes from behind the camera into the dark
	const hall = {};
	const surface = (name, tone, opacity) => {
		const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: opacity < 1, depthWrite: opacity >= 1 });
		material.colorNode = vec3(tone).mul(fog());
		if (opacity < 1) material.opacityNode = float(1).sub(shared.reflection.mul(1 - opacity));
		hall[name] = { mesh: mesh(material) };
		hall[name].mesh.renderOrder = opacity < 1 ? 1 : 0;
	};
	surface('floor', 0.012, 0.25);
	surface('ceiling', 0.25, 1);
	surface('left', 0.55, 1);
	surface('right', 0.55, 1);

	return {
		...scene.stage,
		hall,

		// An easel's picture (or its reflection, under the floor, upside down and darker the deeper)
		picture(index, reflected = false) {
			const map = scene.textures[index];
			const at = { crop: uniform(new THREE.Vector2(1, 1)), shade: uniform(1) };
			const material = new THREE.MeshBasicNodeMaterial({ side: reflected ? THREE.DoubleSide : THREE.FrontSide });
			let colour = cover(map, at.crop).rgb.mul(at.shade);
			if (reflected) colour = colour.mul(shared.reflection).mul(float(1).sub(smoothstep(float(0), shared.near.mul(0.5), shared.floor.sub(positionWorld.y))));
			material.colorNode = colour;
			return { mesh: mesh(material), at, ratio: map.image.width / map.image.height };
		},

		// An easel's glass panel: faintly green, clear in the middle, catching the light along its edges
		glass() {
			const at = { shade: uniform(1), size: uniform(new THREE.Vector2(1, 1)) };
			const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
			// how close to an edge this point is, px (the panel's size in px, so the edge is as thick all round)
			const edge = min(min(uv().x, uv().x.oneMinus()).mul(at.size.x), min(uv().y, uv().y.oneMinus()).mul(at.size.y));
			const rim = float(1).sub(smoothstep(0, 3, edge));
			material.colorNode = vec3(0.78, 0.9, 0.86).mul(at.shade);
			material.opacityNode = mix(float(0.05), float(0.7), rim).mul(shared.glass);
			const m = mesh(material);
			m.renderOrder = 2;
			return { mesh: m, at };
		},

		// An easel's concrete block (or its reflection): lit by its faces' angles
		block(reflected = false) {
			const at = { shade: uniform(1) };
			const material = new THREE.MeshBasicNodeMaterial({ side: reflected ? THREE.DoubleSide : THREE.FrontSide });
			const lit = float(0.45).add(max(dot(normalize(normalLocal), vec3(LIGHT.x, LIGHT.y, LIGHT.z)), 0).mul(0.55));
			let colour = vec3(0.3, 0.295, 0.285).mul(lit).mul(at.shade);
			if (reflected) colour = colour.mul(shared.reflection).mul(float(1).sub(smoothstep(float(0), shared.near.mul(0.3), shared.floor.sub(positionWorld.y))));
			material.colorNode = colour;
			return { mesh: mesh(material, box), at };
		},

		// A light across the ceiling: white, fading into the dark with the hall
		lamp() {
			const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
			material.colorNode = vec3(1, 0.98, 0.94).mul(fog());
			return { mesh: mesh(material) };
		},

		// The camera for this frame, turned `turn` radians (+ to the left), its view shifted `shift` px and
		// `widen` times wider; the hall's fade, floor, reflection and glass
		shape({ perspective, originX, originY, far, turn, shift, widen, near, darkness, floor, reflection, glass }) {
			scene.aim({ perspective, originX, originY, far, turn, shift, widen });
			shared.camera.value = perspective;
			shared.near.value = near;
			shared.far.value = far;
			shared.darkness.value = darkness;
			shared.floor.value = floor;
			shared.reflection.value = reflection;
			shared.glass.value = glass;
		},

		// Placed with its middle at x, y, z, `width` × `height` (× `depth`) px, turned `tilt` about the horizontal
		// axis; `flip` mirrors it upside down (a reflection); a picture's crop from its width / height
		place(item, { x, y, z, width, height, depth = 1, tilt = 0, flip = false, shade = 1 }) {
			item.mesh.position.set(x, y, z);
			item.mesh.rotation.set(tilt, 0, 0);
			item.mesh.scale.set(width, flip ? -height : height, depth);
			if (item.at) item.at.shade.value = shade;
			if (item.at?.crop) cropTo(item.at.crop.value, width / height, item.ratio);
			if (item.at?.size) item.at.size.value.set(width, height);
			item.mesh.visible = true;
		},

		// A wall, floor or ceiling: from `from` to `to` (depths, z), `across` wide, at x, y, turned
		span(item, { x, y, from, to, across, wall }) {
			item.mesh.position.set(x, y, (from + to) / 2);
			item.mesh.rotation.set(wall ? 0 : -Math.PI / 2, wall ? Math.PI / 2 : 0, 0);
			item.mesh.scale.set(wall ? from - to : across, wall ? across : from - to, 1);
			item.mesh.visible = true;
		},
	};
}

// The rows: row n (an integer, unbounded both ways) stands `perspective` px from the camera, where its
// pictures are drawn at their own size, when the scroll has moved n rows; the others `spacing` behind one
// another. Row n is held by slot n mod ROW_SLOTS.
export class Easels extends View {
	// count: how many images there are; stage: this file's; live: the settings as they're drawn (eased by
	// js/demo.js)
	constructor(count, stage, live) {
		super(stage, live);
		// Easel k of slot s shows image order[(k + 5 s) mod count]: no easel the image of the one beside it or
		// behind it. Each is its picture, glass and block, and the picture's and block's reflections; each row
		// has a light across the ceiling.
		const order = shuffled(count, 71);
		this.slots = Array.from({ length: ROW_SLOTS }, (_, s) => ({
			lamp: stage.lamp(),
			easels: Array.from({ length: MAX_COLUMNS }, (_, k) => {
				const image = order[(k + 5 * s) % count];
				return { picture: stage.picture(image), mirror: stage.picture(image, true), glass: stage.glass(), block: stage.block(), base: stage.block(true) };
			}),
		}));
		this.pieces = this.slots.flatMap((slot) => [slot.lamp, ...slot.easels.flatMap((easel) => Object.values(easel))]);
		this.resize();
	}

	// progress: how many rows the walk has gone through, as a float, unbounded in both directions
	render(progress) {
		// Nothing to draw when the walk, the settings and the pointer haven't moved since the last frame
		if (!this.changed(progress)) return;
		const S = this.live;
		const { vw, vh, pointer } = this;

		const perspective = S.perspective;
		const spacing = (S.spacing / 100) * perspective;
		const rows = Math.max(2, Math.min(ROW_SLOTS - 3, Math.round(S.rows)));
		const columns = Math.max(2, Math.min(MAX_COLUMNS, 2 * Math.round(S.columns / 2)));
		// A picture (its height varies a little from easel to easel), its glass panel and block, all from the
		// size; the floor and ceiling from where the pictures hang (at eye level, the screen's middle line, y up)
		const tall = (S.size / 100) * vh;
		const wide = tall * S.ratio;
		const across = wide * (S.gap / 100 + 1);
		const floor = -tall * 1.35;
		const ceiling = floor + tall * (S.height / 100);
		const half = (columns / 2 + 0.95) * across;
		const far = perspective + rows * spacing;
		const blockHeight = tall * 0.24;

		this.stage.shape({
			perspective,
			originX: S.originX,
			originY: S.originY,
			far: far + spacing,
			turn: -pointer.x * S.look * DEG,
			// and looks up and down a little: the view shifted the other way
			shift: { x: 0, y: -pointer.y * (S.look / 30) * vh * 0.25 },
			// the faster the walk, the wider the view (`speedWiden` wider at full speed)
			widen: 1 + (S.speedWiden / 100) * this.pace,
			near: perspective * 0.6,
			darkness: S.darkness / 100,
			floor,
			reflection: S.reflection / 100,
			glass: S.glass / 100,
		});

		// The hall, from behind the camera to the dark
		const { hall } = this.stage;
		const back = perspective + 50;
		const end = perspective - far - spacing;
		this.stage.span(hall.floor, { x: 0, y: floor, from: back, to: end, across: 2 * half });
		this.stage.span(hall.ceiling, { x: 0, y: ceiling, from: back, to: end, across: 2 * half });
		this.stage.span(hall.left, { x: -half, y: (floor + ceiling) / 2, from: back, to: end, across: ceiling - floor, wall: true });
		this.stage.span(hall.right, { x: half, y: (floor + ceiling) / 2, from: back, to: end, across: ceiling - floor, wall: true });

		const place = (item, spec) => this.place(item, spec);
		// from the row just passed to the farthest
		const last = Math.floor(progress + rows);
		const first = Math.max(Math.floor(progress - perspective / spacing), last - ROW_SLOTS + 1);
		for (let n = first; n <= last; n++) {
			// px from the camera to the row, and where that is
			const distance = perspective + (n - progress) * spacing;
			if (distance <= NEAR) continue;
			const z = perspective - distance;
			const slot = this.slots[mod(n, ROW_SLOTS)];
			// Darker the further (by `darkness` at the far end, in linear light); the farthest out of the dark
			// as it arrives
			const shade = Math.pow(1 - (S.darkness / 100) * smooth(perspective * 0.6, far, distance), 2.2) * (1 - smooth(far - spacing, far, distance));
			if (shade <= 0.001) continue;
			// the row's light across the ceiling, halfway to the next row
			place(slot.lamp, { x: 0, y: ceiling - 1, z: z - spacing / 2, width: 2 * half * 0.8, height: spacing * 0.08, tilt: Math.PI / 2 });

			// Every other row set half a column across, so the rows behind show between; an aisle down the
			// middle, so you walk between them
			const shift = mod(n, 2) * 0.5;
			slot.easels.forEach((easel, k) => {
				const column = (k - (columns - 1) / 2 + shift) * across;
				if (k >= columns || Math.abs(column) < across * 0.45) return;
				// the aisle: every easel moved out from the middle by a third of a column
				const x = column + Math.sign(column) * across * 0.35;
				// its picture a little taller or shorter than the others, at eye level
				const height = tall * (0.82 + 0.36 * hash(n * MAX_COLUMNS + k, 2));
				const width = height * S.ratio;
				const panelWidth = width + Math.min(width, height) * 0.3;
				const panelBottom = floor + blockHeight * 0.65;
				const panelTop = height / 2 + tall * 0.35;
				place(easel.block, { x, y: floor + blockHeight / 2, z, width: panelWidth * 0.34, height: blockHeight, depth: blockHeight, shade });
				place(easel.base, { x, y: floor - blockHeight / 2, z, width: panelWidth * 0.34, height: blockHeight, depth: blockHeight, flip: true, shade });
				place(easel.glass, { x, y: (panelBottom + panelTop) / 2, z: z - 1, width: panelWidth, height: panelTop - panelBottom, shade });
				place(easel.picture, { x, y: 0, z, width, height, shade });
				// its reflection, mirrored in the floor
				place(easel.mirror, { x, y: 2 * floor, z, width, height, flip: true, shade });
			});
		}
		this.sweep(this.pieces);

		this.stage.render();
	}
}
