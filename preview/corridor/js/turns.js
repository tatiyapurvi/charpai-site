// Variation 12: turns. A white gallery of straight corridors joined at sharp corners, left, then right, at an
// angle that changes each time, its floor on two levels (a few white steps up or down after some corners) under
// one flat ceiling. You stand in a corridor facing its end, where one large picture hangs straight ahead;
// smaller pictures hang along the side walls, each with its label. Scrolling walks you towards the end picture;
// just before it, the gallery turns and you turn with it, your head a moment before your body, and the next
// corridor opens with its own picture at the far end. The pointer turns your head a little.
//
// Turns lays out the rooms (their lengths, corners, stairs) and your walk round each corner as the scroll goes
// on, all on a plan: x and z across the floor, y up. The stage draws that plan as you see it from where you
// stand: every room's floor, ceiling, walls and stairs as one mesh, written afresh each frame (a few hundred
// quads, shaded per corner in JS), and the pictures, their shadows and labels as flat planes (js/hung.js), all
// fading a little into white with the distance.

import { createScene, THREE, TSL, GALLERY } from './scene.js';
import { createHung } from './hung.js';
import { DEG, hash, mod, shuffled, smooth } from './utils.js';
import { View } from './view.js';

const { uniform, vec3, positionWorld, cameraPosition, attribute, mix, smoothstep, length } = TSL;

// Rooms held at once (one behind you, yours, the ones ahead), and pictures on a side wall at most
const ROOM_SLOTS = 8;
const MAX_PICTURES = 4;
// Steps in a flight at most
const MAX_STAIRS = 8;
// The quads the rooms' mesh can hold
const MAX_QUADS = 2000;
// The nearest the camera sees, px; and where the rooms' quads are cut off in front of it (see send())
const NEAR = 5;
const CUT = NEAR / 2;
// How fast you walk round a corner, as a share of your pace along a corridor
const SLOW = 0.7;
// The white the distance fades into, and the page behind (css/base.css, .is-haze)
const HAZE = new THREE.Color('#f2f1ee');
// The rooms' whites (linear): the gallery's walls (js/scene.js), and this one's floor and ceiling
const WALL = GALLERY.wall[0];
const FLOOR = [0.8, 0.792, 0.775];
const CEILING = [0.88, 0.876, 0.866];
// Across a floor or ceiling, from its left wall (0) to its right (1), in strips [from, to, shade, shade]:
// darker along the walls
const ACROSS = [
	[0, 0.06, 0.84, 1],
	[0.06, 0.94, 1, 1],
	[0.94, 1, 1, 0.84],
];
// Along a step's tread, from its front edge: a little darker there
const TREAD = [
	[0, 0.18, 0.88, 1],
	[0.18, 1, 1, 1],
];
// …and along anything else, one strip
const WHOLE = [[0, 1, 1, 1]];

// eased in and out with no jolt at either end
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
// A heading (radians, 0 straight ahead into the screen, + to the left): which way it goes, and its left
const ahead = (heading) => [-Math.sin(heading), -Math.cos(heading)];
const leftOf = (heading) => [-Math.cos(heading), Math.sin(heading)];

export async function createStage(canvas, images) {
	const scene = await createScene(canvas, images);
	scene.camera.near = NEAR;

	// Shared, set every frame: where the haze starts and ends (px from the camera), and a shadow's soft edge
	const shared = { near: uniform(1), far: uniform(2), blur: uniform(10) };
	const haze = vec3(HAZE.r, HAZE.g, HAZE.b);
	const away = () => smoothstep(shared.near, shared.far, length(positionWorld.sub(cameraPosition)));
	const hazed = (colour) => mix(colour, haze, away().mul(0.6));
	// The pictures, their shadows and labels
	const hung = createHung(scene, { hazed, away, blur: shared.blur, dark: 0.2 });

	// Where you stand on the plan (x, z), your eye's height, which way you look (its cos and sin) and how far
	// in front of your eye a picture is drawn at its own size (`lead`, the perspective): set every frame by
	// shape(). A point of the plan is drawn where you see it: `seenX` across, y up from your eye, `seenZ`
	// deep, your eye at z = lead.
	let you = { x: 0, z: 0, eye: 0, cos: 1, sin: 0, lead: 0 };
	const seenX = (x, z) => (x - you.x) * you.cos - (z - you.z) * you.sin;
	const seenZ = (x, z) => (x - you.x) * you.sin + (z - you.z) * you.cos + you.lead;

	// The rooms: one mesh of quads, four corners each (two triangles), written every frame, each corner with
	// its own shade
	const positions = new Float32Array(MAX_QUADS * 12);
	const tones = new Float32Array(MAX_QUADS * 12);
	const position = new THREE.BufferAttribute(positions, 3);
	const tone = new THREE.BufferAttribute(tones, 3);
	position.setUsage(THREE.DynamicDrawUsage);
	tone.setUsage(THREE.DynamicDrawUsage);
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', position);
	geometry.setAttribute('tone', tone);
	geometry.setIndex(Array.from({ length: MAX_QUADS }, (_, quad) => [0, 1, 2, 0, 2, 3].map((corner) => quad * 4 + corner)).flat());
	geometry.setDrawRange(0, 0);
	const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
	material.colorNode = hazed(attribute('tone', 'vec3'));
	const rooms = scene.add(material, geometry);
	let corners = 0;

	// The quad being written: its corners as they're drawn (x, y, z) with their shades (r, g, b)
	const quad = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0, 0]);
	let filled = 0;
	// Where the camera is and which way it looks (set by shape()): how far in front of it a corner is, less CUT
	let camera = { x: 0, z: 0, fx: 0, fz: -1 };
	const inFront = ([x, , z]) => (x - camera.x) * camera.fx + (z - camera.z) * camera.fz - CUT;
	const put = ([x, y, z, r, g, b]) => {
		const at = corners++ * 3;
		positions[at] = x;
		positions[at + 1] = y;
		positions[at + 2] = z;
		tones[at] = r;
		tones[at + 1] = g;
		tones[at + 2] = b;
	};
	// A quad to the GPU, cut off CUT px in front of the camera, so no triangle reaches behind it (the GPU
	// doesn't always draw a long one that does). What's left is a triangle, a quad or a pentagon, sent as a
	// quad (a triangle's last corner twice), or two
	const send = () => {
		if (corners + 8 > MAX_QUADS * 4) return;
		const depth = quad.map(inFront);
		if (depth.every((d) => d >= 0)) return quad.forEach(put);
		const kept = [];
		for (let i = 0; i < 4; i++) {
			const j = (i + 1) % 4;
			if (depth[i] >= 0) kept.push(quad[i]);
			if (depth[i] >= 0 !== depth[j] >= 0) {
				const t = depth[i] / (depth[i] - depth[j]);
				kept.push(quad[i].map((v, k) => v + (quad[j][k] - v) * t));
			}
		}
		if (kept.length < 3) return;
		for (let i = 0; i < 4; i++) put(kept[Math.min(i, kept.length - 1)]);
		if (kept.length === 5) [0, 3, 4, 4].forEach((i) => put(kept[i]));
	};

	return {
		...scene.stage,
		picture: hung.picture,
		shadow: hung.shadow,
		label: hung.label,

		// This frame's camera (turned `turn`, its view shifted `shift` px and `widen` times wider), the haze from
		// `near` to `hazeFar`, a shadow's soft edge, and where you stand (see `you` above)
		shape({ perspective, originX, originY, far, turn, shift, widen, near, hazeFar, blur, stand }) {
			scene.aim({ perspective, originX, originY, far, turn, shift, widen });
			shared.near.value = near;
			shared.far.value = hazeFar;
			shared.blur.value = blur;
			you = { ...stand, lead: perspective };
			const { x, z } = scene.camera.position;
			camera = { x, z, fx: -Math.sin(turn), fz: -Math.cos(turn) };
		},

		// The rooms' mesh, from scratch: begin(), then every quad as its four corners in order round it, then
		// finish(), which hands it to the GPU. corner(): a point of the plan and its shade, a white × k
		begin() {
			corners = 0;
			filled = 0;
		},
		corner(x, y, z, rgb, k) {
			const c = quad[filled++];
			c[0] = seenX(x, z);
			c[1] = y - you.eye;
			c[2] = seenZ(x, z);
			c[3] = rgb[0] * k;
			c[4] = rgb[1] * k;
			c[5] = rgb[2] * k;
			if (filled === 4) {
				filled = 0;
				send();
			}
		},
		finish() {
			geometry.setDrawRange(0, (corners / 4) * 6);
			for (const attribute of [position, tone]) {
				attribute.clearUpdateRanges();
				attribute.addUpdateRange(0, corners * 3);
				attribute.needsUpdate = true;
			}
			rooms.visible = corners > 0;
		},

		// A flat piece (picture, shadow, label): its middle at x, y, z on the plan, facing (nx, nz) from its
		// wall, `width` × `height` px
		place(item, { x, y, z, nx, nz, width, height }) {
			hung.place(item, {
				x: seenX(x, z),
				y: y - you.eye,
				z: seenZ(x, z),
				turn: Math.atan2(nx * you.cos - nz * you.sin, nx * you.sin + nz * you.cos),
				width,
				height,
			});
		},
	};
}

// The gallery: room n (an integer, unbounded both ways) runs from corner n − 1 to corner n, where it turns
// into room n + 1: left at even corners, right at odd ones. When the scroll has moved n rooms, you stand in
// room n facing its end, `perspective` px from the large picture straight ahead (or a little further, when the
// corner needs the room to turn in). Room n is held by slot n mod ROOM_SLOTS: its end picture and its side
// walls' pictures, each with a shadow and a label.
export class Turns extends View {
	// count: how many images there are; stage: this file's; live: the settings as they're drawn (eased by
	// js/demo.js)
	constructor(count, stage, live) {
		super(stage, live);
		// Picture j of slot k shows image order[(k · 9 + j) mod count]: 0 the end picture, then the left and
		// the right wall's
		const order = shuffled(count, 53);
		const each = 1 + 2 * MAX_PICTURES;
		this.slots = Array.from({ length: ROOM_SLOTS }, (_, k) =>
			Array.from({ length: each }, (_, j) => ({
				picture: stage.picture(order[(k * each + j) % count]),
				shadow: stage.shadow(),
				label: stage.label(),
			})),
		);
		this.pieces = this.slots.flat().flatMap((piece) => Object.values(piece));
		this.resize();
	}

	// progress: how many rooms the walk has gone through, as a float, unbounded in both directions
	render(progress) {
		// Nothing to draw when the walk, the settings and the pointer haven't moved since the last frame
		if (!this.changed(progress)) return;
		const S = this.live;
		const { vw, vh, pointer } = this;

		const m = this.measure();
		const plan = this.layout(progress, m);
		const you = this.walk(plan, m);

		const { perspective, tall, half, height, eye } = m;
		// The perspective origin moves your eye, within the corridor and between the floor and the ceiling
		const offset = Math.max(-half * 0.6, Math.min(half * 0.6, (S.originX / 100 - 0.5) * vw));
		const lift = Math.max(-eye + tall * 0.2, Math.min(height - eye - tall * 0.2, -(S.originY / 100 - 0.5) * vh));
		const far = perspective + (m.rooms + 0.5) * ((perspective * S.roomLength) / 100);
		this.stage.shape({
			perspective,
			originX: 50 + (offset / vw) * 100,
			originY: 50 - (lift / vh) * 100,
			far: far + perspective,
			turn: -pointer.x * S.look * DEG,
			// looking up or down the steps shifts the view (as a shift lens does, so the walls stay upright); the
			// pointer looks up and down a little too
			shift: { x: 0, y: Math.tan(Math.atan(you.slope) * 0.5) * perspective - pointer.y * (S.look / 30) * vh * 0.25 },
			// the faster the walk, the wider the view (`speedWiden` wider at full speed)
			widen: 1 + (S.speedWiden / 100) * this.pace,
			near: perspective * 2,
			hazeFar: far,
			blur: m.blur,
			stand: you,
		});

		this.build(plan, you, m);
		this.hang(plan, m);
		this.sweep(this.pieces);

		this.stage.render();
	}

	// This frame's sizes, from a picture's height (from the screen's height, or its width on a narrow screen):
	// your eye and the pictures' middles a little over a picture above the floor, the ceiling, the steps; the
	// corridor's width from the screen's
	measure() {
		const S = this.live;
		const { vw, vh } = this;
		const tall = (S.size / 100) * Math.min(vh, vw * 1.2);
		const wide = tall * S.ratio;
		const endTall = (S.endSize / 100) * tall;
		const width = (S.width / 100) * vw;
		const count = Math.max(0, Math.min(MAX_PICTURES, Math.round(S.pictures)));
		return {
			perspective: S.perspective,
			tall,
			wide,
			endTall,
			endWide: endTall * S.ratio,
			width,
			half: width / 2,
			height: (tall * S.height) / 100,
			eye: tall * 1.15,
			rise: tall * 0.15,
			tread: tall * 0.26,
			stairs: Math.max(0, Math.min(MAX_STAIRS, Math.round(S.stairs))),
			// pictures on a side wall, and how long a wall they take, 0.6 of a picture apart
			count,
			run: count ? count * wide * 1.6 - wide * 0.6 : 0,
			// rooms drawn ahead
			rooms: Math.max(1, Math.min(ROOM_SLOTS - 3, Math.round(S.ahead))),
			// how far along the walk a turn takes
			turning: Math.max(width * 0.1, (width * S.turnWidth) / 100),
			// a shadow's soft edge
			blur: tall * 0.05,
		};
	}

	// The plan around you: rooms n0 − 1 (behind you) to n0 + `rooms` + 1, n0 the room you're in and `f` how far
	// through the scroll to the next one. corner(n) and room(n) describe each one (worked out once a frame);
	// heading, at and level give every room's heading, the corner at its end and its floor's height, and
	// `ceiling` the one height of the ceiling over them all (heights from room n0's floor).
	layout(progress, m) {
		const S = this.live;
		const { perspective, wide, endWide, width, half, height, stairs, tread, rise, run, turning } = m;

		// Room n's floor: on the upper level (1) or the lower one (0), a flight of steps lower, at random; all on
		// the lower one when there are no steps
		const upper = (n) => (stairs && hash(n, 36) < 0.5 ? 1 : 0);
		// The corner at the end of room n: its turn (+ left, − right), whether a flight of steps goes up (1) or
		// down (−1) to the other level just after it (in room n + 1), or none (0); how far past it, straight on,
		// the wall with the end picture is (`end`); and the walk's turn round it: it leaves room n's middle line
		// `reach` px before the corner and joins room n + 1's as far after it (a curve of length `turning` whose
		// heading eases round: the reach is half its chord over the cosine of half the turn). You stand `rest` px
		// from the end picture: the perspective, or further if the turn needs it.
		const corners = new Map();
		const corner = (n) => {
			if (corners.has(n)) return corners.get(n);
			const angle = Math.max(30, Math.min(120, S.turn + S.vary * (2 * hash(n, 1) - 1))) * DEG;
			const turn = mod(n, 2) ? -angle : angle;
			const step = upper(n + 1) - upper(n);
			let cx = 0;
			let cz = 0;
			for (let i = 0; i < 32; i++) {
				const [x, z] = ahead(angle * smoother((i + 0.5) / 32));
				cx += x;
				cz += z;
			}
			const reach = (Math.hypot(cx, cz) * (turning / 32)) / (2 * Math.cos(angle / 2));
			const end = half / Math.sin(angle);
			const c = { angle, turn, step, reach, end, rest: Math.max(perspective, end + reach + width * 0.05) };
			corners.set(n, c);
			return c;
		};
		// Room n: where its steps start and end (from its first corner, along it; the landing before them is at
		// the last room's height); where its side walls' pictures start, on its left (0) and right (1) wall:
		// after the steps, and on the wall with the last corner's end picture (the right one after a left
		// turn), after that too; and its length, long enough for the steps, the pictures, the walk round both
		// its corners and your place in it
		const lengths = new Map();
		const room = (n) => {
			if (lengths.has(n)) return lengths.get(n);
			const before = corner(n - 1);
			const after = corner(n);
			const first = Math.max(before.reach, half * Math.tan(before.angle / 2)) + width * 0.12;
			const last = first + (before.step ? stairs * tread : 0);
			const begins = [last + width * 0.1, last + width * 0.1];
			begins[before.turn > 0 ? 1 : 0] = Math.max(last + width * 0.1, before.end * Math.cos(before.angle) + endWide / 2 + width * 0.1);
			const least = Math.max(
				Math.max(...begins) + run + half * Math.tan(after.angle / 2) + width * 0.12,
				last + Math.max(after.rest - after.end + after.reach, half * Math.tan(after.angle / 2)) + width * 0.15,
			);
			const r = { first, last, begins, length: Math.max(least, ((perspective * S.roomLength) / 100) * (0.85 + 0.3 * hash(n, 2))) };
			lengths.set(n, r);
			return r;
		};

		// From the corner you're walking towards (corner n0, at 0, 0; room n0 heading straight into the screen)
		// out both ways
		const n0 = Math.floor(progress);
		const from = n0 - 1;
		const to = n0 + m.rooms + 1;
		const heading = new Map([[n0, 0]]);
		const at = new Map([[n0, [0, 0]]]);
		const level = new Map();
		for (let n = n0 + 1; n <= to + 1; n++) heading.set(n, heading.get(n - 1) + corner(n - 1).turn);
		for (let n = n0 - 1; n >= from - 1; n--) heading.set(n, heading.get(n + 1) - corner(n).turn);
		for (let n = n0 + 1; n <= to; n++) {
			const [x, z] = ahead(heading.get(n));
			const [px, pz] = at.get(n - 1);
			at.set(n, [px + room(n).length * x, pz + room(n).length * z]);
		}
		for (let n = n0 - 1; n >= from - 1; n--) {
			const [x, z] = ahead(heading.get(n + 1));
			const [px, pz] = at.get(n + 1);
			at.set(n, [px - room(n + 1).length * x, pz - room(n + 1).length * z]);
		}
		for (let n = from - 1; n <= to; n++) level.set(n, (upper(n) - upper(n0)) * stairs * rise);
		// the ceiling `height` above the upper level, so the rooms on the lower one are a flight of steps taller
		const ceiling = (1 - upper(n0)) * stairs * rise + height;
		return { n0, f: progress - n0, from, to, corner, room, heading, at, level, ceiling };
	}

	// Your walk from room n0 to room n0 + 1: straight down room n0's middle, round corner n0, straight down
	// room n0 + 1's; `f` of the way through the scroll. Where that puts you on the plan (x, z), your eye's
	// height, which way you look (its cos and sin), and the floor's slope just ahead.
	walk({ n0, f, corner, room }, m) {
		const { perspective, width, turning } = m;
		const turnHere = corner(n0);
		const [d0x, d0z] = ahead(0);
		const [d1x, d1z] = ahead(turnHere.turn);
		const straight = turnHere.rest - turnHere.end - turnHere.reach;
		const next = corner(n0 + 1);
		const onward = room(n0 + 1).length - (next.rest - next.end) - turnHere.reach;
		const total = straight + turning + onward;
		// You slow down round the corner (to SLOW of your pace), easing into it and out of it, so the turn takes
		// a fair share of the scroll however long the rooms are: how long each part of the walk takes, and so
		// how far `f` of the way through the scroll has taken you
		const pace = (w) => 1 - (1 - SLOW) * smooth(straight - turning * 0.3, straight + turning * 0.2, w) * (1 - smooth(straight + turning * 0.8, straight + turning * 1.3, w));
		const SAMPLES = 96;
		const times = [0];
		for (let i = 0; i < SAMPLES; i++) times.push(times[i] + total / SAMPLES / pace(((i + 0.5) * total) / SAMPLES));
		const target = f * times[SAMPLES];
		let i = 0;
		while (i < SAMPLES - 1 && times[i + 1] < target) i++;
		const walked = ((i + Math.min(1, (target - times[i]) / (times[i + 1] - times[i]))) * total) / SAMPLES;
		// where you are `w` px along it
		const walkAt = (w) => {
			w = Math.max(0, Math.min(total, w));
			if (w <= straight) return [(turnHere.reach + straight - w) * -d0x, (turnHere.reach + straight - w) * -d0z];
			if (w <= straight + turning) {
				// round the corner: from where the walk leaves room n0's middle line, step by step along its heading
				const t = (w - straight) / turning;
				const parts = Math.max(1, Math.ceil(t * 32));
				let x = -turnHere.reach * d0x;
				let z = -turnHere.reach * d0z;
				for (let i = 0; i < parts; i++) {
					const [ax, az] = ahead(turnHere.turn * smoother(((i + 0.5) / parts) * t));
					x += ax * ((t * turning) / parts);
					z += az * ((t * turning) / parts);
				}
				return [x, z];
			}
			const along = turnHere.reach + w - straight - turning;
			return [along * d1x, along * d1z];
		};
		const [x, z] = walkAt(walked);
		// Your head turns a moment before your body: the same ease, a little earlier
		const lead = Math.min(turning * 0.3, straight);
		const look = turnHere.turn * smoother(Math.min(1, Math.max(0, (walked + lead - straight) / turning)));
		// Up or down the steps after the corner: your eye's height from how far into room n0 + 1 you are
		const climb = turnHere.step * m.stairs * m.rise;
		const flight = room(n0 + 1);
		const floorAt = ([x, z]) => climb * smooth(flight.first - width * 0.1, flight.last + width * 0.1, x * d1x + z * d1z);
		const ground = floorAt([x, z]);
		// and the floor's slope to where the walk will be a little further on
		const slope = (floorAt(walkAt(walked + perspective * 0.4)) - ground) / (perspective * 0.4);
		return { x, z, eye: ground + m.eye, cos: Math.cos(look), sin: Math.sin(look), slope };
	}

	// The rooms' mesh: every room's floor (with its steps), ceiling and walls, quad by quad
	build({ from, to, corner, room, heading, at, level, ceiling }, you, m) {
		const { stage } = this;
		const { half, height, stairs, tread, rise } = m;
		// The mitre at corner n, where room n's walls meet room n + 1's: its left end and its right
		const mitre = (n) => {
			const [ax, az] = leftOf(heading.get(n));
			const [bx, bz] = leftOf(heading.get(n + 1));
			const k = half / (1 + Math.cos(heading.get(n + 1) - heading.get(n)));
			const [x, z] = at.get(n);
			return [
				[x + (ax + bx) * k, z + (az + bz) * k],
				[x - (ax + bx) * k, z - (az + bz) * k],
			];
		};

		stage.begin();
		for (let n = from; n <= to; n++) {
			const theta = heading.get(n);
			const [dx, dz] = ahead(theta);
			const [lx, lz] = leftOf(theta);
			const [sx, sz] = at.get(n - 1);
			const start = mitre(n - 1);
			const finish = mitre(n);
			const r = room(n);
			const low = level.get(n - 1);
			const high = level.get(n);
			// A point of room n: on a mitre line ('start' or 'end'), or `where` px along the room from its first
			// corner; `across` it, from the left wall (0) to the right (1)
			const edge = (where, across) => {
				if (where === 'start' || where === 'end') {
					const [[ax, az], [bx, bz]] = where === 'start' ? start : finish;
					return [ax + (bx - ax) * across, az + (bz - az) * across];
				}
				const v = half * (1 - 2 * across);
				return [sx + where * dx + v * lx, sz + where * dz + v * lz];
			};
			// A level surface from one line across the room (a) to another (b), at height y, in strips across
			// and along
			const surface = (a, b, y, rgb, along = WHOLE) => {
				for (const [f0, f1, k0, k1] of ACROSS) {
					const [a0x, a0z] = edge(a, f0);
					const [a1x, a1z] = edge(a, f1);
					const [b0x, b0z] = edge(b, f0);
					const [b1x, b1z] = edge(b, f1);
					for (const [t0, t1, j0, j1] of along) {
						stage.corner(a0x + (b0x - a0x) * t0, y, a0z + (b0z - a0z) * t0, rgb, k0 * j0);
						stage.corner(a1x + (b1x - a1x) * t0, y, a1z + (b1z - a1z) * t0, rgb, k1 * j0);
						stage.corner(a1x + (b1x - a1x) * t1, y, a1z + (b1z - a1z) * t1, rgb, k1 * j1);
						stage.corner(a0x + (b0x - a0x) * t1, y, a0z + (b0z - a0z) * t1, rgb, k0 * j1);
					}
				}
			};
			// An upright surface along a line, from [ax, az] to [bx, bz], facing (nx, nz): lit by how much it
			// faces you, in bands from the bottom up, each [y, shade]
			const upright = ([ax, az], [bx, bz], bands, rgb, nx, nz) => {
				const lit = 0.84 + 0.15 * (nx * you.sin + nz * you.cos);
				for (let i = 0; i < bands.length - 1; i++) {
					const [y0, s0] = bands[i];
					const [y1, s1] = bands[i + 1];
					stage.corner(ax, y0, az, rgb, lit * s0);
					stage.corner(bx, y0, bz, rgb, lit * s0);
					stage.corner(bx, y1, bz, rgb, lit * s1);
					stage.corner(ax, y1, az, rgb, lit * s1);
				}
			};

			// The floor: with steps, a landing at the last room's height, the steps, then the rest
			if (corner(n - 1).step && stairs) {
				const up = high > low ? 1 : -1;
				surface('start', r.first, low, FLOOR);
				for (let i = 0; i < stairs; i++) {
					const u = r.first + i * tread;
					const top = low + up * (i + 1) * rise;
					const below = low + up * i * rise;
					// the step's tread, and its riser, a little darker
					surface(u, u + tread, top, FLOOR, TREAD);
					const [ax, az] = edge(u, 0);
					const [bx, bz] = edge(u, 1);
					stage.corner(ax, below, az, FLOOR, 0.82);
					stage.corner(bx, below, bz, FLOOR, 0.82);
					stage.corner(bx, top, bz, FLOOR, 0.82);
					stage.corner(ax, top, az, FLOOR, 0.82);
				}
				surface(r.last, 'end', high, FLOOR);
			} else {
				surface('start', 'end', high, FLOOR);
			}
			// The ceiling, flat, at the one height
			surface('start', 'end', ceiling, CEILING);
			// The walls, from below the lower floor up to the ceiling: a shadow along the foot
			const bands = [
				[Math.min(low, high) - 2, 0.82],
				[high + height * 0.12, 1],
				[ceiling, 1.02],
			];
			upright(start[0], finish[0], bands, WALL, -lx, -lz);
			upright(start[1], finish[1], bands, WALL, lx, lz);
		}
		stage.finish();
	}

	// The pictures: every room's end picture and the ones along its side walls
	hang({ from, to, corner, room, heading, at, level }, m) {
		const { tall, wide, endTall, endWide, width, half, eye, count, blur } = m;
		// A picture at x, z on its wall, its middle y up, facing (nx, nz) from it, w × h: 2 px off the wall;
		// its shadow just behind and a little lower; its label to its right as you face it, low
		const onWall = (piece, [x, z], y, [nx, nz], w, h) => {
			this.place(piece.picture, { x: x + nx * 2, y, z: z + nz * 2, nx, nz, width: w, height: h });
			this.place(piece.shadow, { x: x + nx, y: y - tall * 0.03, z: z + nz, nx, nz, width: w + 2 * blur, height: h + 2 * blur });
			const card = w / 2 + tall * 0.1 + tall * 0.08;
			this.place(piece.label, {
				x: x + nx * 1.5 + nz * card,
				y: y - h / 2 + tall * 0.17,
				z: z + nz * 1.5 - nx * card,
				nx,
				nz,
				width: tall * 0.16,
				height: tall * 0.1,
			});
		};
		for (let n = from; n <= to; n++) {
			const slot = this.slots[mod(n, ROOM_SLOTS)];
			const [dx, dz] = ahead(heading.get(n));
			const [lx, lz] = leftOf(heading.get(n));
			const [sx, sz] = at.get(n - 1);
			const r = room(n);
			const high = level.get(n);
			const after = corner(n);
			// The end picture: past corner n, straight on, on the far wall of room n + 1 (its right wall when the
			// gallery turns left, its left wall when it turns right), facing back down room n
			if (n < to) {
				const [ex, ez] = at.get(n);
				const facing = leftOf(heading.get(n + 1)).map((v) => v * Math.sign(after.turn));
				onWall(slot[0], [ex + dx * after.end, ez + dz * after.end], high + eye + tall * 0.08, facing, endWide, endTall);
			}
			// The side walls: from where its pictures start (see room() in layout()) to before the next corner,
			// evenly
			const ends = r.length - half * Math.tan(after.angle / 2) - width * 0.12;
			for (const side of [0, 1]) {
				const begins = r.begins[side];
				const space = ends - begins;
				const fit = Math.max(0, Math.min(count, Math.floor((space + wide * 0.6) / (wide * 1.6))));
				for (let j = 0; j < fit; j++) {
					const u = begins + ((j + 0.5) * space) / fit;
					const v = side ? -half : half;
					onWall(slot[1 + side * MAX_PICTURES + j], [sx + u * dx + v * lx, sz + u * dz + v * lz], high + eye, side ? [lx, lz] : [-lx, -lz], wide, tall);
				}
			}
		}
	}
}
