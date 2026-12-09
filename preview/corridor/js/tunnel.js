// Variation 04: 03's field of pictures, flown through like a tunnel. The pictures spread around a path and
// leave its middle clear. With the pointer in the middle of the screen the path runs straight ahead; as the
// pointer moves aside the path bends towards it, the near pictures barely and the far ones most, each
// picture turning with the path. Holding the pointer down flies forward fast (the boost, in js/demo.js),
// and the faster it goes, the more the whole image streaks towards the vanishing point. The pictures bow
// like a cloth as they fly: their edges sweep back with the speed, across their width and their height, and
// when it changes (a warp starting or ending) they spring past and wobble back.
//
// Drawn on 03's stage (js/field.js): the same planes, ratios and depth-of-field blur, with its streak and
// the bow.

import { Field, order } from './field.js';
import { wobble } from './spring.js';
import { hash, mod, reducedMotion, smooth } from './utils.js';

// The cloth: each picture's bow, across its width and across its height, is a spring, slowed by the air,
// pulled towards a bow set by the speed (its edges swept back, more the faster it flies, up to `bow` of
// MAX_CURL at SPEED pictures per second and beyond). How stiff (its natural frequency, radians per second):
// each picture a little different, and each one a little softer across its height (TALL), so they don't
// all wobble together, nor its two ways.
const MAX_CURL = 1.4;
const SPEED = 14;
const STIFF = 17;
const TALL = 0.9;
const WAYS = ['x', 'y'];

// Where picture n sits around the path, -1…1 each way: the ring around it is cut into sectors, and each run
// of pictures as long as there are sectors has one in every sector, in a shuffled order and anywhere inside
// it; its distance out is spread evenly over the ring's area, from the hollow (a share of the edge) out
const SECTORS = 12;
const spot = (n, hollow) => {
	const run = Math.floor(n / SECTORS);
	const sector = order(run, SECTORS)[n - run * SECTORS];
	const angle = ((sector + 0.5 + (hash(n, 3) - 0.5) * 0.8) / SECTORS) * 2 * Math.PI;
	const radius = Math.sqrt(hollow * hollow + (1 - hollow * hollow) * hash(n, 4));
	return [Math.cos(angle) * radius, Math.sin(angle) * radius];
};

// 03's Field, with its pictures placed around a path instead of across the screen
export class Tunnel extends Field {
	// count: how many images there are; stage: js/field.js's; live: the settings as they're drawn (eased
	// by js/demo.js); size: the elements, a multiple of count, more than the pictures drawn at once
	constructor(count, stage, live, size) {
		super(count, stage, live, size);
		// the boost's speed once its streaks are on, pictures per second, set by js/demo.js every frame
		this.warp = 0;
		// Each element's bow across its width (x) and its height (y): how far (`at`, radians) and how fast
		// it's changing (`speed`), and each way's stiffness
		this.elements.forEach((element, k) => {
			const stiff = STIFF * (0.8 + 0.4 * hash(k, 7));
			element.bows = { x: { at: 0, speed: 0 }, y: { at: 0, speed: 0 } };
			element.stiff = { x: stiff, y: stiff * TALL };
		});
	}

	// progress: how many pictures the tunnel has moved, as a float, unbounded in both directions
	render(progress) {
		const S = this.live;
		const { vw, vh, pointer } = this;
		const time = performance.now() / 1000;
		const elapsed = Math.min(0.1, time - (this.time ?? time));
		this.time = time;

		// The cloth: the speed (pictures per second, scrolling or at warp) sets the bow each picture is pulled
		// towards, on a spring that rebounds (js/spring.js). With reduced motion, or no bow, flat.
		const flying = elapsed > 0 && this.progress !== undefined ? (progress - this.progress) / elapsed : 0;
		this.progress = progress;
		const rigid = S.bow <= 0 || reducedMotion.matches;
		const goal = rigid ? 0 : (S.bow / 100) * MAX_CURL * Math.tanh(flying / SPEED);
		const damping = 1 - 0.9 * (S.wobble / 100);
		let springing = false;
		for (const { bows, stiff } of this.elements) {
			for (const way of WAYS) {
				const bow = bows[way];
				if (rigid) {
					bow.at = bow.speed = 0;
					continue;
				}
				wobble(bow, goal, stiff[way], damping, elapsed);
				if (Math.abs(bow.at - goal) > 0.0005 || Math.abs(bow.speed) > 0.005) springing = true;
			}
		}

		// Nothing to draw when nothing has changed since the last frame and no picture is still springing
		// (while one is, the time keeps the frames coming)
		if (!this.changed(progress, this.warp, springing && time)) return;

		const m = this.measure();
		const { perspective, step, far, focus } = m;
		const hollow = S.hollow / 100;

		// The path's middle, d px from the camera, has moved bend × d² across: it leaves the camera
		// straight and turns more the further it goes, so that at the far end it's seen `curve` of the way
		// to the screen's edge, on the pointer's side
		const bendX = (pointer.x * (S.curve / 100) * (vw / 2)) / (far * perspective);
		const bendY = (-pointer.y * (S.curve / 100) * (vh / 2)) / (far * perspective);

		this.stage.aim(perspective, S.originX, S.originY, far, { x: 0, y: 0 });
		// The streak, over the whole image (js/field.js): how far the tunnel moves, px, in the `streak` ms
		// everything smears over; how far along its line through the vanishing point each pixel reads (twice
		// that against the distance of the focus, at most 3); and how fast that is, 0…1 (eased, full at 12
		// pictures in that time), which softens the pictures' edges, up to 40% of their size
		const travel = this.warp * step * (S.streak / 1000);
		const soften = 0.4 * smooth(0, 12, (this.warp * S.streak) / 1000);
		this.stage.streak({
			// where the path vanishes: the perspective origin, moved with the bend (at the far end, `curve`
			// of the way to the screen's edge on the pointer's side)
			centre: { x: S.originX / 100 + pointer.x * (S.curve / 100) * 0.5, y: S.originY / 100 + pointer.y * (S.curve / 100) * 0.5 },
			amount: Math.min(3, (2 * travel) / focus),
		});

		const first = Math.floor(progress) + 1;
		const last = Math.floor(progress + m.depth);
		for (let n = first; n <= last; n++) {
			// px from the camera
			const distance = (n - progress) * step;
			if (distance <= 0) continue;
			const element = this.elements[mod(n, this.elements.length)];

			// The picture faces back along the path, turned by its slope there; its place around the path
			// turns with it
			const turnY = -Math.atan(2 * bendX * distance);
			const turnX = Math.atan(2 * bendY * distance);
			const [sx, sy] = spot(n, hollow);
			const ox = sx * m.spanX;
			const oy = -sy * m.spanY;
			this.place(element, {
				x: bendX * distance * distance + ox * Math.cos(turnY),
				y: bendY * distance * distance + oy * Math.cos(turnX) + ox * Math.sin(turnY) * Math.sin(turnX),
				z: perspective - distance + oy * Math.sin(turnX) - ox * Math.sin(turnY) * Math.cos(turnX),
				...this.optics(n, distance, m),
				turnX,
				turnY,
				soften,
				curl: { x: element.bows.x.at, y: element.bows.y.at },
			});
		}
		this.sweep(this.elements);

		this.stage.render();
	}
}
