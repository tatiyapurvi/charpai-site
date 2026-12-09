// Variation 07: riffling through prints. The pictures stand upright one behind another, in rows side by
// side, like prints in a box you flip through. Scrolling moves you along the rows: the print you're at
// stands straight up facing you, the ones ahead lean back a little with their tops showing above it, and
// the ones you pass fall forward towards you and out of view, flexing like paper as they turn. Each
// row follows the scroll a beat after the one on its left, so a flip runs across them like a wave. With
// "settle on a whole print" on, the scroll settles on one (js/demo.js's `snap` setting).
//
// Riffle works out where every print is, how far it's tipped and how much it bows; the stage draws them on
// the shared scene (js/scene.js), one plane each, curled in its vertex shader (TSL).

import { createScene, THREE, TSL, cover, cropTo, sinc } from './scene.js';
import { createSpring, wobble } from './spring.js';
import { DEG, mod, reducedMotion, shuffled, smooth } from './utils.js';
import { View } from './view.js';

const { uniform, uv, vec3, positionLocal, sin, cos, float, frontFacing, select, clamp, mix } = TSL;

// At most this many rows side by side
const MAX_ROWS = 5;
// The paper: each print's top follows its bottom edge on a spring, slowed by the air, so it trails behind
// as the print turns and springs past when it stops. How stiff (its natural frequency, radians per second):
// STIFF at "bow" 0%, SOFT at 100%
const STIFF = 30;
const SOFT = 4.2;
// The light comes from in front, this far up (radians)
const ABOVE = 0.5;

export async function createStage(canvas, images) {
	const scene = await createScene(canvas, images);
	// Each print can bow: 24 strips up its height
	const sheet = new THREE.PlaneGeometry(1, 1, 1, 24);
	// how strongly the prints are lit by their angle, 0…1
	const light = uniform(0.5);

	return {
		...scene.stage,

		// A print showing image `index`
		picture(index) {
			const map = scene.textures[index];
			const at = {
				// the middle of its bottom edge, px
				base: uniform(new THREE.Vector3()),
				// its width and height, px
				size: uniform(new THREE.Vector2(1, 1)),
				// how far it's tipped at its bottom edge, radians: 0 upright, more falling towards you, less
				// leaning back
				tilt: uniform(0),
				// how far it curls from its bottom edge to its top, radians: its bow
				bow: uniform(0),
				// the part of the image it shows (object-fit: cover)
				crop: uniform(new THREE.Vector2(1, 1)),
				// how far out of the dark it is, 0…1
				shade: uniform(1),
			};
			// t: up the print, 0 at its bottom edge, 1 at its top. It turns evenly along the way (an arc),
			// from `tilt` at the bottom to `tilt + bow` at the top. A point is then the arc's chord from the
			// bottom edge: t × height × sinc(half its turn), at the middle angle.
			const t = uv().y;
			const half = at.bow.mul(t).mul(0.5);
			const along = t.mul(at.size.y).mul(sinc(half));
			const middle = at.tilt.add(half);
			const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
			material.positionNode = vec3(
				at.base.x.add(positionLocal.x.mul(at.size.x)),
				at.base.y.add(along.mul(cos(middle))),
				at.base.z.add(along.mul(sin(middle))),
			);
			// Lit from in front and above by its angle at each point, so a bow shows as a sheen: upright
			// = 1, leaning back lighter, tipped towards you darker. Its back is plain black.
			const angle = at.tilt.add(at.bow.mul(t));
			const lit = clamp(cos(angle.add(ABOVE)).div(Math.cos(ABOVE)), 0.15, 1.2);
			const front = cover(map, at.crop)
				.rgb.mul(mix(float(1), lit, light))
				.mul(at.shade);
			material.colorNode = select(frontFacing, front, vec3(0));
			return { mesh: scene.add(material, sheet), at, ratio: map.image.width / map.image.height };
		},

		// The camera for this frame, `far` px deep, at the perspective origin; the light's strength
		shape({ perspective, originX, originY, far, lit }) {
			scene.aim({ perspective, originX, originY, far });
			light.value = lit;
		},

		// x, y, z: the middle of its bottom edge
		place(pic, { x, y, z, width, height, tilt, bow, ratio, shade }) {
			pic.at.base.value.set(x, y, z);
			pic.at.size.value.set(width, height);
			pic.at.tilt.value = tilt;
			pic.at.bow.value = bow;
			cropTo(pic.at.crop.value, ratio, pic.ratio);
			pic.at.shade.value = shade;
			pic.mesh.visible = true;
		},
	};
}

// The rows: print n of a row (an integer, unbounded both ways) is the one you're at when the row has moved n
// prints; the ones after it stand `spacing` behind one another.
export class Riffle extends View {
	// count: how many images there are; stage: this file's; live: the settings as they're drawn (eased by
	// js/demo.js)
	constructor(count, stage, live) {
		super(stage, live);
		this.count = count;
		// Every row goes through all the images in the same shuffled order, each row a fifth of the way
		// round from the one beside it, so no print shows the image of the one beside it or behind it. Print
		// n of a row is drawn by its print n mod count, which always shows the same image.
		const order = shuffled(count, 23);
		const offset = Math.max(1, Math.floor(count / MAX_ROWS));
		this.rows = Array.from({ length: MAX_ROWS }, (_, r) => {
			// Each row follows the scroll on its own spring (see render()). No rebound; progress is in prints,
			// so restDelta is small.
			const follow = { progress: 0 };
			return {
				prints: Array.from({ length: count }, (_, k) => stage.picture(order[(k + r * offset) % count])),
				follow,
				spring: createSpring(follow, { lag: 0.001, restDelta: 0.0001 }),
				placed: false,
			};
		});
		this.prints = this.rows.flatMap((row) => row.prints);
		this.resize();
	}

	// progress: how many prints the scroll has moved, as a float, unbounded in both directions
	render(progress) {
		const S = this.live;
		const { vw, vh, pointer } = this;
		const time = performance.now() / 1000;
		const elapsed = Math.min(0.1, time - (this.time ?? time));
		this.time = time;

		// The rows: as many as asked (an odd number, so one is in the middle), fewer when the screen is too
		// narrow for them to keep at least 45% of their size. The prints are `size` tall, or narrower to fit
		// across.
		const tall = (S.size / 100) * vh;
		const gapRatio = S.gap / 100;
		const fit = (rows) => Math.min(tall * S.ratio, (vw * 0.94) / (rows + (rows - 1) * gapRatio));
		let rows = Math.max(1, Math.min(MAX_ROWS, 2 * Math.round((S.rows - 1) / 2) + 1));
		while (rows > 1 && fit(rows) < 0.45 * tall * S.ratio) rows -= 2;
		const width = fit(rows);
		const height = width / S.ratio;
		const first = (MAX_ROWS - rows) / 2;

		// Each row follows the scroll on its own spring, a beat (`rowDelay` s of lag) more than the one on its
		// left: a new goal whenever the scroll moves, and .to() carries on from where the row is, with its
		// speed. The rows not drawn follow too, so they're in place when "rows" changes.
		const moved = progress !== this.progress;
		this.progress = progress;
		for (let r = 0; r < MAX_ROWS; r++) {
			const row = this.rows[r];
			if (!row.placed) {
				row.spring.jump({ progress });
				row.placed = true;
			} else if (moved) {
				const beat = Math.min(Math.max(r - first, 0), rows - 1);
				row.spring.to({ progress }, { lag: Math.max(0.001, S.rowDelay * beat) });
			}
		}

		// Nothing to draw when nothing has moved since the last frame and no print is still springing (while
		// one is, the time keeps the frames coming)
		if (!this.changed(progress, ...this.rows.map((row) => row.follow.progress), this.springing && time)) return;

		const perspective = S.perspective;
		const spacing = (S.spacing / 100) * perspective;
		const ahead = Math.max(1, Math.round(S.ahead));
		// how far the prints ahead lean back: `speedLean` degrees further at full scroll speed
		const lean = Math.min(80, S.lean + S.speedLean * this.pace) * DEG;
		const gap = gapRatio * width;
		// the prints' bottom edges, px up from the middle of the screen (y up in the scene)
		const floor = -vh / 2 + (S.bottom / 100) * vh;
		const darkness = S.darkness / 100;
		// How a print turns, u prints after the one you're at: passed, it falls towards you, slowly at first,
		// like a print tipping over, and lands gently, flat one print on; ahead, it leans back, from upright at
		// your place to `lean` one print on. Both start and end at rest, so neither way does it set off or stop
		// at full speed.
		const tiltAt = (u) => (u < 0 ? (Math.PI / 2) * smooth(0, 1, Math.min(1, -u) ** 1.5) : -lean * smooth(0, 1, u));
		// The paper (see STIFF): its natural frequency, from the bow, and its damping, from "elastic" (`wobble`;
		// 0: none past its rest, 100: a long wobble). With no bow, or reduced motion, the prints stay flat.
		const rigid = S.bow <= 0 || reducedMotion.matches;
		const stiff = STIFF * (SOFT / STIFF) ** (S.bow / 100);
		const damping = 1 - 0.9 * (S.wobble / 100);
		// How far past the print behind (or the one in front) a top may swing, radians: well clear of it
		const room = Math.asin(Math.min(1, (0.6 * spacing) / height));
		let springing = false;

		this.stage.shape({
			perspective,
			originX: S.originX + pointer.x * S.follow,
			originY: S.originY + pointer.y * S.follow,
			far: perspective + (ahead + 1) * spacing + height,
			lit: S.light / 100,
		});

		for (let j = 0; j < rows; j++) {
			const row = this.rows[first + j];
			const p = row.follow.progress;
			const x = (j - (rows - 1) / 2) * (width + gap);
			// from the prints fallen past you to the farthest ahead
			for (let n = Math.ceil(p - 2); n <= Math.floor(p + ahead); n++) {
				// u: how many prints after the one you're at (negative: passed)
				const u = n - p;
				const tilt = tiltAt(u);
				// Darker the further ahead (by `darkness` at the farthest), in linear light; the farthest comes
				// out of the dark as it arrives
				const deep = Math.min(1, Math.max(0, u / ahead));
				const shade = Math.pow(1 - darkness * deep, 2.2) * (1 - smooth(ahead - 1, ahead, u));
				if (shade <= 0.001) continue;
				// The paper: the print's top (`pic.top`: its angle and how fast that's changing) is pulled towards
				// its bottom edge's angle on a spring that rebounds (js/spring.js). Turning, it trails behind; when
				// the turn stops, it swings past and wobbles back to rest, flat. A print coming into view (not
				// drawn in the last frame, or as another print of the row) starts at rest.
				const pic = row.prints[mod(n, this.count)];
				if (pic.n !== n || pic.frame !== this.frame - 1 || rigid) {
					pic.n = n;
					pic.top = { at: tilt, speed: 0 };
				} else {
					wobble(pic.top, tilt, stiff, damping, elapsed);
					if (Math.abs(pic.top.at - tilt) > 0.0005 || Math.abs(pic.top.speed) > 0.005) springing = true;
				}
				// The bow is how far the top is from the bottom edge's angle. It never takes it past the print
				// behind (more than `room` beyond lying against it) or the one in front, nor below flat: softly
				// (tanh), so it slows into those limits instead of stopping at them.
				const lo = Math.min(0, tiltAt(u + 1) - tilt) - room;
				const hi = Math.max(0, Math.min(Math.PI / 2, tiltAt(u - 1) + room) - tilt);
				const bend = pic.top.at - tilt;
				const bow = bend < 0 ? lo * Math.tanh(bend / lo) : hi > 1e-6 ? hi * Math.tanh(bend / hi) : 0;
				this.place(pic, {
					x,
					y: floor,
					z: -u * spacing,
					width,
					height,
					tilt,
					bow,
					ratio: S.ratio,
					shade,
				});
			}
		}
		this.sweep(this.prints);
		this.springing = springing;

		this.stage.render();
	}
}
