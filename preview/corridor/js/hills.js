// Variation 11: hills. An open white gallery whose floor and ceiling rise and fall together in long, gentle
// hills, round skylights cut into the ceiling, after SANAA's Rolex Learning Center. Free-standing curved
// white walls stand along the way, one side then the other, each turned a little towards you and hung with
// a few pictures and their small labels. Scrolling walks you through it, the way weaving gently left and
// right, up over each rise and down into the hollow behind it; the camera looks where you're going, and the
// distance fades into white. The pointer turns your head a little.
//
// Hills lays out the walk (where you are, where you look, where each wall stands) as the scroll goes on; the
// stage draws the floor and ceiling (two grids bent into the hills in TSL, shaded by their slope), the walls
// (each bent into its arc and standing on the floor in TSL) and, flat against them, the pictures, their
// shadows and labels, all fading into the haze. The hills and the way are the same functions in JS and TSL.

import { createScene, THREE, TSL, GALLERY } from './scene.js';
import { createHung } from './hung.js';
import { DEG, mod, shuffled } from './utils.js';
import { View } from './view.js';

const { uniform, uv, vec2, vec3, float, positionLocal, positionWorld, cameraPosition, attribute, sin, cos, max, mix, smoothstep, length, normalize, dot, fract, floor, fwidth, select } = TSL;

// At most this many walls held at once, and pictures on a wall
const WALL_SLOTS = 16;
const MAX_PICTURES = 4;
// The nearest the camera sees, px
const NEAR = 5;
// The white the distance fades into, and the page behind (css/base.css, .is-haze)
const HAZE = new THREE.Color('#f2f1ee');

const TAU = Math.PI * 2;

// The hills and the way, as shares of the spacing between walls (along) and of a picture's height (across):
// the floor's height is two waves, mostly along the walk and a little across it; the way, two waves from
// side to side. Their wavelengths aren't multiples of each other, so the walk doesn't repeat for a long while.
const HILLS = { along: [7.1, 3.7], across: [16, 11], mix: [0.65, 0.35], offset: 2.1 };
const WAY = { along: [5.3, 2.9], mix: [0.75, 0.25], offset: 1.3 };

export async function createStage(canvas, images) {
	const scene = await createScene(canvas, images);
	scene.camera.near = NEAR;

	// Shared, set every frame by shape(). Everything is placed relative to you: x across from where you are,
	// y up from your eye, z `lead` (the perspective) px behind the plane where a picture is drawn at its own
	// size, so your eye is at z = lead. The hills' waves come as their numbers per px (k along, c across) and
	// their phases where you are (p), kept small in JS, so the shader never sees a large distance.
	const shared = {
		lead: uniform(900),
		here: uniform(0), // where you are across the hall (the way's x), px
		eye: uniform(0), // your eye's height, px
		hills: uniform(0),
		k1: uniform(0),
		k2: uniform(0),
		c1: uniform(0),
		c2: uniform(0),
		p1: uniform(0),
		p2: uniform(0),
		hall: uniform(1000), // floor to ceiling, px
		// the floor and ceiling grids: how wide, from how far behind you, and how long
		wide: uniform(1),
		behind: uniform(0),
		span: uniform(1),
		// the haze: from `near` to `far` px from the camera
		near: uniform(1),
		far: uniform(2),
		// the skylights: their spacing (px), the grid's offset along the walk and its first row, their radius
		sky: uniform(500),
		skyShift: uniform(0),
		skyRow: uniform(0),
		skyRadius: uniform(100),
		// the walls: their thickness, height, and how far they go into the floor (so no gap shows on a slope)
		thick: uniform(10),
		tall: uniform(600),
		sink: uniform(20),
		// a picture's shadow's soft edge, px
		blur: uniform(10),
	};
	const haze = vec3(HAZE.r, HAZE.g, HAZE.b);

	// The floor's height at x (across, from the hall's middle line) and dz (along, from your eye), and its
	// slope there (d/dx, d/dz)
	const waves = (x, dz) => [dz.mul(shared.k1).add(shared.p1).add(x.mul(shared.c1)), dz.mul(shared.k2).add(shared.p2).sub(x.mul(shared.c2))];
	const heightAt = (x, dz) => {
		const [a, b] = waves(x, dz);
		return sin(a).mul(HILLS.mix[0]).add(sin(b).mul(HILLS.mix[1])).mul(shared.hills);
	};
	const slopeAt = (x, dz) => {
		const [a, b] = waves(x, dz);
		const ca = cos(a).mul(HILLS.mix[0]);
		const cb = cos(b).mul(HILLS.mix[1]);
		return vec2(ca.mul(shared.c1).sub(cb.mul(shared.c2)), ca.mul(shared.k1).add(cb.mul(shared.k2))).mul(shared.hills);
	};
	// How far into the haze a point is, by its distance from the camera, and a colour faded into it
	const away = () => smoothstep(shared.near, shared.far, length(positionWorld.sub(cameraPosition)));
	const hazed = (colour) => mix(colour, haze, away());

	// The floor and the ceiling: a grid from behind you to the far end of the haze, its rows closer together
	// near you, bent into the hills (the ceiling `hall` above the floor, the same shape). Shaded by their
	// slope: the floor lit from above, ahead; the ceiling by the light the floor throws back, with its
	// skylights, round, white, here and there.
	const grid = new THREE.PlaneGeometry(1, 1, 96, 420);
	const ground = (ceiling) => {
		const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
		const x = positionLocal.x.mul(shared.wide);
		const dz = shared.behind.sub(positionLocal.y.add(0.5).pow(1.7).mul(shared.span));
		const y = heightAt(x.add(shared.here), dz).sub(shared.eye).add(ceiling ? shared.hall : 0);
		material.positionNode = vec3(x, y, shared.lead.add(dz));
		// in the fragment shader: where this point is, from positionWorld
		const fx = positionWorld.x.add(shared.here);
		const fdz = positionWorld.z.sub(shared.lead);
		const slope = slopeAt(fx, fdz);
		if (!ceiling) {
			const normal = normalize(vec3(slope.x.negate(), 1, slope.y.negate()));
			const lit = max(dot(normal, normalize(vec3(0.25, 1, 0.55))), 0);
			material.colorNode = hazed(vec3(...GALLERY.floor[0]).mul(lit.pow(3).mul(0.45).add(0.55)));
		} else {
			const normal = normalize(vec3(slope.x, -1, slope.y));
			const lit = max(dot(normal, normalize(vec3(0, -1, 0.8))), 0);
			const tone = vec3(0.86, 0.855, 0.845).mul(lit.mul(0.3).add(0.7));
			// The skylights: a grid along and across the hall, every other row shifted half a cell, a light in
			// about half of the cells (a hash of the cell)
			const along = fdz.add(shared.skyShift).div(shared.sky);
			const row = floor(along).add(shared.skyRow);
			const across = fx.div(shared.sky).add(row.mul(0.5));
			const cell = vec2(floor(across), row);
			const lucky = fract(sin(dot(cell, vec2(12.9898, 78.233))).mul(43758.5453));
			const off = length(vec2(fract(across).sub(0.5), fract(along).sub(0.5))).mul(shared.sky);
			const edge = max(fwidth(off), 0.5);
			const light = float(1).sub(smoothstep(shared.skyRadius.sub(edge), shared.skyRadius.add(edge), off)).mul(smoothstep(0.42, 0.46, lucky));
			material.colorNode = hazed(mix(tone, vec3(1, 1, 0.99), light));
		}
		const mesh = scene.add(material, grid);
		mesh.frustumCulled = false;
		return { mesh };
	};
	const floorPlane = ground(false);
	const ceilingPlane = ground(true);

	// A wall: a curved slab, x from -0.5 to 0.5 along its arc, y from 0 (its foot) to 1 (its top), z -1 (its
	// back) to 1 (its face, towards the way), with its faces, top and ends; which of those each point is on
	// (`face`: 0 face, 1 back, 2 top, 3 an end)
	const slab = (() => {
		const positions = [];
		const uvs = [];
		const faces = [];
		const index = [];
		const part = (columns, rows, at, face) => {
			const start = positions.length / 3;
			for (let j = 0; j <= rows; j++) {
				for (let i = 0; i <= columns; i++) {
					const [a, h, o] = at(i / columns, j / rows);
					positions.push(a, h, o);
					uvs.push(a + 0.5, h);
					faces.push(face);
				}
			}
			for (let j = 0; j < rows; j++) {
				for (let i = 0; i < columns; i++) {
					const v = start + j * (columns + 1) + i;
					index.push(v, v + 1, v + columns + 1, v + 1, v + columns + 2, v + columns + 1);
				}
			}
		};
		part(48, 1, (u, v) => [u - 0.5, v, 1], 0);
		part(48, 1, (u, v) => [u - 0.5, v, -1], 1);
		part(48, 1, (u, v) => [u - 0.5, 1, v * 2 - 1], 2);
		part(1, 1, (u, v) => [-0.5, v, u * 2 - 1], 3);
		part(1, 1, (u, v) => [0.5, v, u * 2 - 1], 3);
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
		geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
		geometry.setAttribute('face', new THREE.Float32BufferAttribute(faces, 1));
		geometry.setIndex(index);
		return geometry;
	})();

	// The pictures, their shadows and labels (js/hung.js)
	const hung = createHung(scene, { hazed, away, blur: shared.blur, dark: 0.22 });

	return {
		...scene.stage,
		// picture(index), shadow(), label(), and place() for them
		...hung,

		// A wall: its arc's middle (x, dz from your eye), which way its face looks (m, a unit vector in x, z,
		// towards the way), its length along the arc and the arc's radius. Bent into its arc, its foot on the
		// floor, in the vertex shader.
		wall() {
			const at = { x: uniform(0), dz: uniform(0), mx: uniform(1), mz: uniform(0), length: uniform(1), radius: uniform(1e6) };
			const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
			const m = vec2(at.mx, at.mz);
			// along the wall, to the right as you face it
			const d = vec2(at.mz, at.mx.negate());
			// The point `a` of the way along the arc: from its middle, along d and curving towards m, the
			// centre of its circle (2 sin² for tiny angles); out along the arc's normal by `o` of half the
			// wall's thickness
			const bend = (a) => a.mul(at.length).div(at.radius);
			const beta = bend(positionLocal.x);
			const half = sin(beta.mul(0.5));
			const normal = m.mul(cos(beta)).sub(d.mul(sin(beta)));
			const point = vec2(at.x, at.dz)
				.add(d.mul(sin(beta).mul(at.radius)))
				.add(m.mul(half.mul(half).mul(2).mul(at.radius)))
				.add(normal.mul(positionLocal.z.mul(shared.thick.mul(0.5))));
			const foot = heightAt(point.x.add(shared.here), point.y).sub(shared.eye).sub(shared.sink);
			material.positionNode = vec3(point.x, foot.add(positionLocal.y.mul(shared.tall.add(shared.sink))), shared.lead.add(point.y));
			// White, lit by which way each part faces (towards you a little brighter, so the curve shows), a
			// shadow along its foot, the top brightest, the ends darkest
			const face = attribute('face', 'float');
			const along = bend(uv().x.sub(0.5));
			const facing = m.mul(cos(along)).sub(d.mul(sin(along))).mul(select(face.lessThan(0.5), float(1), float(-1)));
			const lit = dot(facing, normalize(vec2(-0.25, 1))).mul(0.5).add(0.5);
			const foot2 = smoothstep(0, 0.22, uv().y).mul(0.2).add(0.8);
			const tone = select(face.lessThan(1.5), lit.mul(0.12).add(0.86).mul(foot2), select(face.lessThan(2.5), float(1), float(0.84)));
			material.colorNode = hazed(vec3(...GALLERY.wall[0]).mul(tone));
			const mesh = scene.add(material, slab);
			mesh.frustumCulled = false;
			return { mesh, at };
		},

		// This frame's walk: the camera (turned `turn` towards the way, its view shifted `shift` px and `widen`
		// times wider) and every shared value above
		shape({ perspective, originX, originY, far, turn, shift, widen, values }) {
			for (const key in values) shared[key].value = values[key];
			scene.aim({ perspective, originX, originY, far, turn, shift, widen });
			floorPlane.mesh.visible = true;
			ceilingPlane.mesh.visible = true;
		},

		placeWall(wall, { x, dz, mx, mz, length, radius }) {
			wall.at.x.value = x;
			wall.at.dz.value = dz;
			wall.at.mx.value = mx;
			wall.at.mz.value = mz;
			wall.at.length.value = length;
			wall.at.radius.value = radius;
			wall.mesh.visible = true;
		},
	};
}

// The walk: wall n (an integer, unbounded both ways) stands `perspective` px ahead of you, where its pictures
// are drawn at their own size, when the scroll has moved n walls, the next `spacing` further on; on the left
// for even n, on the right for odd. Wall n is held by slot n mod WALL_SLOTS.
export class Hills extends View {
	// count: how many images there are; stage: this file's; live: the settings as they're drawn (eased by
	// js/demo.js)
	constructor(count, stage, live) {
		super(stage, live);
		// Picture j of slot k shows image order[(k · MAX_PICTURES + j) mod count]
		const order = shuffled(count, 29);
		this.slots = Array.from({ length: WALL_SLOTS }, (_, k) => ({
			wall: stage.wall(),
			pieces: Array.from({ length: MAX_PICTURES }, (_, j) => ({
				picture: stage.picture(order[(k * MAX_PICTURES + j) % count]),
				shadow: stage.shadow(),
				label: stage.label(),
			})),
		}));
		this.all = this.slots.flatMap((slot) => [slot.wall, ...slot.pieces.flatMap((piece) => Object.values(piece))]);
		this.resize();
	}

	// progress: how many walls the walk has passed, as a float, unbounded in both directions
	render(progress) {
		// Nothing to draw when the walk, the settings and the pointer haven't moved since the last frame
		if (!this.changed(progress)) return;
		const S = this.live;
		const { vw, vh, pointer } = this;

		const perspective = S.perspective;
		const spacing = (S.spacing / 100) * perspective;
		const ahead = Math.max(2, Math.min(WALL_SLOTS - 4, Math.round(S.ahead)));
		const count = Math.max(1, Math.min(MAX_PICTURES, Math.round(S.pictures)));
		// A picture's size from the screen's height (on a narrow screen, from its width); everything else from
		// a picture's height: the eye (and the pictures' middles) one picture above the floor, the walls and
		// the hall's height, the hills
		const tall = (S.size / 100) * Math.min(vh, vw * 1.2);
		const wide = tall * S.ratio;
		const eye = tall;
		const hall = (tall * S.hall) / 100;
		const far = perspective + ahead * spacing;

		// The hills and the way, here (see HILLS, WAY). Their phases where you are: the walk's distance so
		// far, in spacings, so the hills stay where they are when the spacing changes, only longer or shorter
		const z = -progress;
		const k = HILLS.along.map((n) => TAU / (n * spacing));
		const c = HILLS.across.map((n) => TAU / (n * tall));
		const p = [mod((TAU * z) / HILLS.along[0], TAU), mod((TAU * z) / HILLS.along[1] + HILLS.offset, TAU)];
		const hills = (spacing * S.hills) / 100;
		const heightAt = (x, dz) => hills * (HILLS.mix[0] * Math.sin(dz * k[0] + p[0] + x * c[0]) + HILLS.mix[1] * Math.sin(dz * k[1] + p[1] - x * c[1]));
		const w = WAY.along.map((n) => TAU / (n * spacing));
		const q = [mod((TAU * z) / WAY.along[0], TAU), mod((TAU * z) / WAY.along[1] + WAY.offset, TAU)];
		const weave = (spacing * S.weave) / 100;
		const wayAt = (dz) => weave * (WAY.mix[0] * Math.sin(dz * w[0] + q[0]) + WAY.mix[1] * Math.sin(dz * w[1] + q[1]));

		// Where you are, and where you look: at the way 0.8 of the perspective ahead, turned towards it, and up
		// or down by half of the hill's rise to it. Not by tipping the camera, which would lean the walls and
		// pictures, but by shifting the view (as a shift lens does), so they stay upright.
		const here = wayAt(0);
		const eyeHeight = heightAt(here, 0) + eye;
		const look = perspective * 0.8;
		const there = wayAt(-look);
		const turn = Math.atan2(here - there, look);
		const pitch = 0.5 * Math.atan2(heightAt(there, -look) - heightAt(here, 0), Math.hypot(look, there - here));
		// The perspective origin moves your eye, within the way and between the floor and the ceiling
		const offset = ((S.width / 100) * vw) / 2;
		const eyeX = Math.max(-offset * 0.6, Math.min(offset * 0.6, (S.originX / 100 - 0.5) * vw));
		const eyeY = Math.max(-eye + tall * 0.2, Math.min(hall - eye - tall * 0.2, -(S.originY / 100 - 0.5) * vh));

		// The skylights: a grid of cells 1.7 pictures wide; its offset and first row where you are
		const sky = tall * 1.7;
		const travelled = progress * spacing;
		const thick = Math.max(4, tall * 0.045);
		const blur = tall * 0.05;
		this.stage.shape({
			perspective,
			originX: 50 + (eyeX / vw) * 100,
			originY: 50 - (eyeY / vh) * 100,
			far: far + 2 * spacing,
			turn: turn - pointer.x * S.look * DEG,
			// looking up the hill shifts the view down; the pointer looks up and down a little too
			shift: { x: 0, y: Math.tan(pitch) * perspective - pointer.y * (S.look / 30) * vh * 0.25 },
			// the faster the walk, the wider the view (`speedWiden` wider at full speed)
			widen: 1 + (S.speedWiden / 100) * this.pace,
			values: {
				lead: perspective,
				here,
				eye: eyeHeight,
				hills,
				k1: k[0],
				k2: k[1],
				c1: c[0],
				c2: c[1],
				p1: p[0],
				p2: p[1],
				hall,
				wide: 2.4 * far,
				behind: perspective * 0.6,
				span: perspective * 0.6 + far + 2 * spacing,
				near: perspective * 0.8,
				far: far,
				sky,
				skyShift: mod(-travelled, sky),
				skyRow: Math.floor(-travelled / sky),
				skyRadius: sky * 0.2,
				thick,
				tall: (tall * S.walls) / 100,
				sink: tall * 0.2,
				blur,
			},
		});

		// The walls: `pictures` on each, `wide` apart and wide margins at the ends; an arc of `curve` degrees,
		// its face to the way, turned `facing` degrees towards you
		const gap = wide * 0.5;
		const margin = wide * 0.55;
		const length = count * wide + (count - 1) * gap + 2 * margin;
		const arc = Math.max(S.curve * DEG, 0.001);
		const radius = length / arc;
		const facing = S.facing * DEG;
		const labelWidth = tall * 0.16;
		const labelHeight = tall * 0.1;
		// how far the wall bends forward over half of something `size` px wide on it
		const sag = (size) => radius * (1 - Math.cos(size / 2 / radius));

		const place = (item, spec) => this.place(item, spec);
		const last = Math.floor(progress + ahead);
		const first = Math.max(Math.floor(progress - (perspective + length) / spacing), last - WALL_SLOTS + 1);
		for (let n = first; n <= last; n++) {
			const side = mod(n, 2) ? 1 : -1;
			const dz = -perspective - (n - progress) * spacing;
			// The way there and its direction (forward, in x and z), and to your left of it
			const slope = (wayAt(dz - 1) - wayAt(dz + 1)) / 2;
			const norm = Math.hypot(slope, 1);
			const fx = slope / norm;
			const fz = -1 / norm;
			const [lx, lz] = [fz, -fx];
			// the wall's middle, `offset` to its side, and its face: towards the way, turned towards you
			const x = wayAt(dz) - here - side * offset * lx;
			const wz = dz - side * offset * lz;
			const mx = side * lx * Math.cos(facing) - fx * Math.sin(facing);
			const mz = side * lz * Math.cos(facing) - fz * Math.sin(facing);
			const slot = this.slots[mod(n, WALL_SLOTS)];
			this.stage.placeWall(slot.wall, { x, dz: wz, mx, mz, length, radius });
			this.keep(slot.wall);
			// along the wall, to the right as you face it
			const [ax, az] = [mz, -mx];
			// The point `s` px along the arc from its middle, `out` px in front of the wall's face, and which
			// way it faces there
			const onWall = (s, out) => {
				const beta = s / radius;
				const nx = mx * Math.cos(beta) - ax * Math.sin(beta);
				const nz = mz * Math.cos(beta) - az * Math.sin(beta);
				const along = Math.sin(beta) * radius;
				const towards = 2 * Math.sin(beta / 2) ** 2 * radius;
				return {
					x: x + ax * along + mx * towards + nx * (thick / 2 + out),
					dz: wz + az * along + mz * towards + nz * (thick / 2 + out),
					turn: Math.atan2(nx, nz),
				};
			};
			slot.pieces.forEach((piece, j) => {
				if (j >= count) return;
				// Each picture flat against the curved wall, touching it at its edges; its shadow just behind it,
				// a little lower; its label to its right, low
				const s = -length / 2 + margin + wide / 2 + j * (wide + gap);
				const at = onWall(s, sag(wide + 2 * blur) + 1.5);
				const middle = heightAt(at.x + here, at.dz) - eyeHeight + eye;
				place(piece.picture, { x: at.x, y: middle, z: perspective + at.dz, turn: at.turn, width: wide, height: tall });
				const behind = onWall(s, sag(wide + 2 * blur) + 0.5);
				place(piece.shadow, { x: behind.x, y: middle - tall * 0.03, z: perspective + behind.dz, turn: behind.turn, width: wide + 2 * blur, height: tall + 2 * blur });
				const card = onWall(s + wide / 2 + tall * 0.1 + labelWidth / 2, sag(labelWidth) + 0.5);
				place(piece.label, { x: card.x, y: middle - tall / 2 + tall * 0.12 + labelHeight / 2, z: perspective + card.dz, turn: card.turn, width: labelWidth, height: labelHeight });
			});
		}
		this.sweep(this.all);

		this.stage.render();
	}
}
