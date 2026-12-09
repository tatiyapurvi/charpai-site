// Variation 09: an enfilade, a row of gallery rooms one behind another, each doorway in line with the next.
// You stand in a room facing its back wall, hung salon-style, edge to edge with pictures of different sizes
// around a doorway; through it, the next room's back wall and doorway, and the next, nested into the dark.
// Scrolling walks you through the doorways from room to room, the side walls (also hung) passing by. Each
// room hangs differently and has its own lamp: the room you're in is the brightest, each one beyond dimmer.
// The pointer turns your head a little. The rooms are a white gallery, as 08's room.
//
// Enfilade lays out every room (its surfaces and the cells of its hang) and places them as the walk goes on;
// the stage draws them on the shared scene (js/scene.js), one plane per surface and per picture, lit by their
// room's lamp (TSL).

import { createScene, THREE, TSL, GALLERY, cover, cropTo } from './scene.js';
import { DEG, mod, shuffled, smooth } from './utils.js';
import { View } from './view.js';

const { uniform, uv, vec3, float, positionWorld, length, mix, abs, max, smoothstep } = TSL;

// Rooms held at once (the one behind you, yours, the ones ahead and one more), and pictures in a room at most
const ROOM_SLOTS = 8;
const MAX_PICTURES = 96;
// Each room's surfaces: floor, ceiling, left and right walls, and its back wall around the doorway (left of
// it, right of it, above it)
const SURFACES = ['floor', 'ceiling', 'left', 'right', 'backLeft', 'backRight', 'backTop'];
// The nearest the camera sees, px: far enough that the far rooms keep their depth apart (the pictures a px
// or two off their walls), near enough for the doorways you walk through
const NEAR = 20;

export async function createStage(canvas, images) {
	const scene = await createScene(canvas, images);
	scene.camera.near = NEAR;
	const plane = new THREE.PlaneGeometry(1, 1);

	// A room's light, shared by everything in it: where its lamp is (px, in the scene), how far it reaches
	// (px), and how bright the room is (0…1, dimmer for the rooms ahead, fading out at the far end)
	const room = () => ({ lamp: uniform(new THREE.Vector3()), reach: uniform(1), lit: uniform(1) });
	// How lit a point is: a little everywhere, more the nearer the lamp
	const lighting = (at, strength) => {
		const d = length(positionWorld.sub(at.lamp)).div(at.reach);
		return float(0.25).add(float(0.75).div(d.mul(d).mul(2).add(1))).mul(at.lit).mul(mix(float(1), float(1.6), strength));
	};
	// how strongly the lamps light the pictures and walls, 0…1
	const strength = uniform(0.7);

	// plain meshes, placed by their position, turn and scale
	const mesh = (material) => scene.add(material, plane, { placed: true });

	return {
		...scene.stage,
		room,

		// A surface of a room: the gallery's whites (js/scene.js), darker towards its edges where it meets the
		// next surface, lit by the room's lamp. Pushed back in the depth buffer, so the pictures on it always win.
		surface(at, kind) {
			const [colour, edge] = GALLERY[kind === 'floor' || kind === 'ceiling' ? kind : 'wall'];
			const toEdge = max(abs(uv().x.sub(0.5)), abs(uv().y.sub(0.5)));
			const gallery = vec3(...colour).mul(mix(edge, 1, smoothstep(0.2, 0.5, toEdge).oneMinus()));
			const material = new THREE.MeshBasicNodeMaterial();
			material.colorNode = gallery.mul(lighting(at, strength));
			material.polygonOffset = true;
			material.polygonOffsetFactor = 2;
			material.polygonOffsetUnits = 2;
			return { mesh: mesh(material) };
		},

		// A picture showing image `index`, lit by its room's lamp
		picture(at, index) {
			const map = scene.textures[index];
			const crop = uniform(new THREE.Vector2(1, 1));
			const material = new THREE.MeshBasicNodeMaterial();
			material.colorNode = cover(map, crop).rgb.mul(lighting(at, strength));
			return { mesh: mesh(material), crop, ratio: map.image.width / map.image.height };
		},

		// The camera for this frame, `far` px deep, turned `turn` radians (+ to the left), its view shifted
		// `shift` px and `widen` times wider; the lamps' strength (0…1)
		shape({ perspective, originX, originY, far, turn, shift, widen, light }) {
			scene.aim({ perspective, originX, originY, far, turn, shift, widen });
			strength.value = light;
		},

		// Placed at x, y, z (its middle), turned `turn` radians about the vertical axis or `tilt` about the
		// horizontal one, `width` × `height` px; a picture's crop from its width / height
		place(item, { x, y, z, width, height, turn = 0, tilt = 0 }) {
			item.mesh.position.set(x, y, z);
			item.mesh.rotation.set(tilt, turn, 0);
			item.mesh.scale.set(width, height, 1);
			if (item.crop) cropTo(item.crop.value, width / height, item.ratio);
			item.mesh.visible = true;
		},
	};
}

// a number 0…1 from a seed, the same every time: where a wall's cuts fall
const random = (seed) => {
	const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
	return x - Math.floor(x);
};

// A salon hang: the rectangle [x0, x1] × [y0, y1] cut in two again and again (across its longer side, at 38–62%),
// each piece a picture once it's about `cell` px or smaller; `seed` makes every wall's cuts its own
const hang = (x0, y0, x1, y1, cell, seed, out, depth = 0) => {
	const w = x1 - x0;
	const h = y1 - y0;
	if (w < cell * 0.25 || h < cell * 0.25) return;
	const big = Math.max(w, h) > cell * 1.25 || (depth < 1 && Math.max(w, h) > cell * 0.9);
	if (!big || depth > 7 || out.length >= MAX_PICTURES) {
		out.push([x0, y0, x1, y1]);
		return;
	}
	const at = 0.38 + 0.24 * random(seed);
	if (w >= h) {
		const x = x0 + w * at;
		hang(x0, y0, x, y1, cell, seed * 2 + 1, out, depth + 1);
		hang(x, y0, x1, y1, cell, seed * 2 + 2, out, depth + 1);
	} else {
		const y = y0 + h * at;
		hang(x0, y0, x1, y, cell, seed * 2 + 1, out, depth + 1);
		hang(x0, y, x1, y1, cell, seed * 2 + 2, out, depth + 1);
	}
};

// The rooms: room n (an integer, unbounded both ways) has its back wall `perspective` px from the camera,
// where its pictures are drawn at their own size, when the scroll has moved n rooms; the rooms are `depth`
// deep, one after another, each doorway in line with the next. Room n is held by slot n mod ROOM_SLOTS.
export class Enfilade extends View {
	// count: how many images there are; stage: this file's; live: the settings as they're drawn (eased by
	// js/demo.js)
	constructor(count, stage, live) {
		super(stage, live);
		// Picture k of slot s shows image order[(s × 11 + k) mod count]: the rooms in a row show different
		// images, and no picture the image of the one before it
		const order = shuffled(count, 59);
		this.slots = Array.from({ length: ROOM_SLOTS }, (_, s) => {
			const at = stage.room();
			return {
				n: null,
				at,
				surfaces: Object.fromEntries(SURFACES.map((kind) => [kind, stage.surface(at, kind)])),
				pictures: Array.from({ length: MAX_PICTURES }, (_, k) => stage.picture(at, order[(s * 11 + k) % count])),
				// the hang laid out for this room with these settings
				layout: null,
				key: null,
			};
		});
		this.pieces = this.slots.flatMap((slot) => [...Object.values(slot.surfaces), ...slot.pictures]);
		this.resize();
	}

	// Room n's hang, in its own space (x across, y up, from the floor's middle; along a side wall from the back
	// wall): its back wall around the doorway, then its left and right walls, each a `border` in from its edges.
	// The side walls hang a little larger (they're seen at an angle). Should the room come to more pictures
	// than it holds, the cells grow until they fit, so every wall is hung.
	layout(n, size) {
		const { width, height, depth, doorWidth, doorHeight, border } = size;
		const bottom = border * 2.5;
		const top = height - border;
		const walls = [
			// the back wall: left of the doorway, right of it, above it
			[-width / 2 + border, bottom, -doorWidth / 2 - border, top, 'back', 1, 1],
			[doorWidth / 2 + border, bottom, width / 2 - border, top, 'back', 2, 1],
			[-doorWidth / 2 - border, doorHeight + border, doorWidth / 2 + border, top, 'back', 3, 1],
			// the side walls, along their length from the back wall
			[border, bottom, depth - border, top, 'left', 4, 1.3],
			[border, bottom, depth - border, top, 'right', 5, 1.3],
		];
		let cell = size.cell;
		for (let tries = 0; ; tries++) {
			const cells = [];
			for (const [x0, y0, x1, y1, side, seed, larger] of walls) {
				if (y1 - y0 < cell * 0.3 || x1 - x0 < cell * 0.3) continue;
				const out = [];
				hang(x0, y0, x1, y1, cell * larger, n * 7 + seed, out);
				for (const c of out) cells.push({ side, rect: c });
			}
			if (cells.length <= MAX_PICTURES || tries > 12) return cells.slice(0, MAX_PICTURES);
			cell *= 1.12;
		}
	}

	// progress: how many rooms the walk has gone through, as a float, unbounded in both directions
	render(progress) {
		// Nothing to draw when the walk, the settings and the pointer haven't moved since the last frame
		if (!this.changed(progress)) return;
		const S = this.live;
		const { vw, vh, pointer } = this;

		const perspective = S.perspective;
		// The room: its height a share of the screen's at its back wall, its width as its own share; its
		// depth from the perspective; the doorway and the hang from them
		const height = (S.roomHeight / 100) * vh;
		const width = (S.roomWidth / 100) * vw;
		const depth = (S.depth / 100) * perspective;
		const doorWidth = (S.doorWidth / 100) * width;
		const doorHeight = (S.doorHeight / 100) * height;
		// between pictures; the wall left round each hung area, at the floor, ceiling, corners and doorway
		const gap = (S.gap / 100) * height;
		const border = 0.014 * height;
		const cell = height / Math.max(1, S.density);
		const size = { width, height, depth, doorWidth, doorHeight, cell, border };
		const key = [width, height, depth, doorWidth, doorHeight, cell].map((v) => Math.round(v)).join();
		const ahead = Math.max(1, Math.round(S.rooms));
		const floor = -height / 2;

		this.stage.shape({
			perspective,
			originX: S.originX,
			originY: S.originY,
			far: perspective + (ahead + 1) * depth + 1000,
			turn: -pointer.x * S.look * DEG,
			// and looks up and down a little: the view shifted the other way
			shift: { x: 0, y: -pointer.y * (S.look / 30) * vh * 0.25 },
			// the faster the walk, the wider the view (`speedWiden` wider at full speed)
			widen: 1 + (S.speedWiden / 100) * this.pace,
			light: S.light / 100,
		});

		const place = (item, spec) => this.place(item, spec);
		// from the room behind you to the last one ahead, and one more, still dark, so the farthest fades in
		// from black instead of showing up half lit when you walk into the next room
		const first = Math.floor(progress) - 1;
		const last = Math.floor(progress) + ahead + 1;
		for (let n = first; n <= last; n++) {
			// its back wall, px from the camera, and where that is in the scene
			const distance = perspective + (n - progress) * depth;
			const back = perspective - distance;
			const slot = this.slots[mod(n, ROOM_SLOTS)];
			if (slot.n !== n || slot.key !== key) {
				slot.n = n;
				slot.key = key;
				slot.layout = this.layout(n, size);
			}
			// Its light: full in the room you're in (and behind), `dim` more for each room ahead; the last one
			// out of the dark as it arrives
			const beyond = Math.max(0, (distance - perspective) / depth);
			slot.at.lit.value = Math.pow(S.dim / 100, beyond) * (1 - smooth(ahead - 0.5, ahead + 0.5, beyond));
			slot.at.lamp.value.set(0, floor + height * 0.92, back + depth * 0.5);
			slot.at.reach.value = Math.max(width, depth) * 0.7;
			if (slot.at.lit.value <= 0.001 || back - 1 > perspective + depth) continue;

			const sf = slot.surfaces;
			const middle = back + depth / 2;
			place(sf.floor, { x: 0, y: floor, z: middle, width, height: depth, tilt: -Math.PI / 2 });
			place(sf.ceiling, { x: 0, y: floor + height, z: middle, width, height: depth, tilt: Math.PI / 2 });
			place(sf.left, { x: -width / 2, y: 0, z: middle, width: depth, height, turn: Math.PI / 2 });
			place(sf.right, { x: width / 2, y: 0, z: middle, width: depth, height, turn: -Math.PI / 2 });
			const sideWidth = (width - doorWidth) / 2;
			place(sf.backLeft, { x: -width / 2 + sideWidth / 2, y: 0, z: back, width: sideWidth, height });
			place(sf.backRight, { x: width / 2 - sideWidth / 2, y: 0, z: back, width: sideWidth, height });
			place(sf.backTop, { x: 0, y: floor + (doorHeight + height) / 2, z: back, width: doorWidth, height: height - doorHeight });

			// The pictures, `gap` apart, 2 px off their walls
			slot.layout.forEach(({ side, rect: [a0, y0, a1, y1] }, k) => {
				const pic = slot.pictures[k];
				const w = a1 - a0 - gap;
				const h = y1 - y0 - gap;
				if (w <= 1 || h <= 1) return;
				const y = floor + (y0 + y1) / 2;
				if (side === 'back') place(pic, { x: (a0 + a1) / 2, y, z: back + 2, width: w, height: h });
				// on a side wall, `a` runs from the back wall towards you
				else if (side === 'left') place(pic, { x: -width / 2 + 2, y, z: back + (a0 + a1) / 2, width: w, height: h, turn: Math.PI / 2 });
				else place(pic, { x: width / 2 - 2, y, z: back + (a0 + a1) / 2, width: w, height: h, turn: -Math.PI / 2 });
			});
		}
		this.sweep(this.pieces);

		this.stage.render();
	}
}
