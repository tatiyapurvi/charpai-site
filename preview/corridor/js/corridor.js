// The corridor: pictures in two rows, one along each wall, the camera between them. Scrolling moves every
// picture along its row towards the camera. A picture that has passed the camera comes back at the far
// end of its row, already faded into the black, so the corridor never ends.
//
// This file works out where every picture is along its row and how it follows the scroll. The shape of
// the walls, and drawing them, is the stage's: js/circles.js (variation 01) or js/spiral.js (08).

import { createSpring } from './spring.js';
import { DEG, mod } from './utils.js';
import { View } from './view.js';

export class Corridor extends View {
	// count: how many pictures there are; stage: the variation's, which shapes and draws them;
	// live: the settings as they're drawn (eased by js/demo.js); size: elements per row, a multiple of
	// count / 2, enough for the pictures the stage draws at once
	constructor(count, stage, live, size = count) {
		super(stage, live);

		// Picture n along row s (0 left, 1 right) shows image (2n + s) mod count, in element n mod size.
		// Since 2 × size is a multiple of count, an element always shows the same image.
		this.size = size;
		this.walls = [0, 1].map((side) =>
			Array.from({ length: size }, (_, n) => {
				const picture = stage.picture((2 * n + side) % count);
				// Each element follows the corridor's progress on its own spring (see render()). No
				// rebound; progress is in pictures, so restDelta is small.
				const follow = { progress: 0 };
				const spring = createSpring(follow, { lag: 0.001, restDelta: 0.0001 });
				// n: the picture along the row it last showed
				return { picture, follow, spring, n: null, shown: false, frame: -1, drawn: -1 };
			}),
		);
		// Which end leads: 0 while the corridor moves forwards (the pictures nearest you), 1 back (the
		// farthest). From rest it switches at once, since lag changes nothing then; when you reverse
		// mid-motion it eases across, so no trailing picture's lag drops at once and snaps it forward.
		this.back = 0;
		this.backTarget = 0;
		this.resize();
	}

	// progress: how many pictures the corridor has moved, as a float, unbounded in both directions
	render(progress) {
		const S = this.live;
		const trail = S.trail / 1000;
		const time = performance.now() / 1000;
		const elapsed = time - (this.time ?? time);
		this.time = time;
		// any picture's spring still catching up
		const trailing = this.walls.some((items) => items.some((item) => item.frame === this.frame && item.spring.isActive()));

		if (this.last !== undefined && progress !== this.last) {
			const target = progress > this.last ? 0 : 1;
			if (target !== this.backTarget && !trailing) this.back = target;
			this.backTarget = target;
		}
		this.last = progress;
		this.back += (this.backTarget - this.back) * (1 - Math.exp(-elapsed / 0.3));
		if (Math.abs(this.backTarget - this.back) < 0.001) this.back = this.backTarget;

		// Nothing to draw when nothing has changed since the last frame and every picture's spring has
		// caught up (while one hasn't, the time keeps the frames coming)
		if (!this.changed(progress, trailing && time, this.back)) return;

		const height = (S.height / 100) * this.vh;
		const width = height * S.ratio;
		const step = width * (1 + S.gap / 100);
		// Positions u count pictures past the plane where a picture is drawn at its own size. The stage
		// shapes this frame and says how many pictures to draw behind the plane (near) and past it (far).
		const { near, far } = this.stage.shape({ S, width, height, step, vw: this.vw, vh: this.vh, pointer: this.pointer, speed: this.speed, size: this.size });

		for (let side = 0; side < 2; side++) {
			const items = this.walls[side];
			const shift = side * S.offset;
			const turn = (side ? -1 : 1) * S.angle * DEG;
			const first = Math.ceil(progress - shift - near);
			const last = Math.floor(progress - shift + far);
			// the picture in front of this one; a trailing picture never comes closer to it than touching
			let ahead = -Infinity;

			for (let n = first; n <= last; n++) {
				const item = items[mod(n, this.size)];
				// Each picture follows the corridor on its own spring, with more lag the further it
				// is from the end you scroll towards: forwards, the pictures up to the plane lead and each
				// one past it trails `trail` more; back, the far end leads and each one nearer trails more.
				// A new goal every frame: .to() carries on from where the picture is, with its speed, so
				// when you change direction it simply turns around. Lag only applies to this move.
				const now = n + shift - progress;
				const depth = (1 - this.back) * Math.max(0, now) + this.back * Math.max(0, far - now);
				// A picture coming into the corridor (an element taken from the other end of the loop,
				// or one back after a while away) starts where its neighbour is (the one before it, else
				// the one after), trailing as much as it does, so it doesn't run into it; with neither, at
				// the corridor's place. At rest.
				if (item.n !== n || item.frame !== this.frame - 1) {
					item.n = n;
					const before = items[mod(n - 1, this.size)];
					const after = items[mod(n + 1, this.size)];
					const from =
						before.n === n - 1 && before.frame === this.frame
							? before.follow.progress
							: after.n === n + 1
								? after.follow.progress
								: progress;
					item.spring.jump({ progress: from });
				}
				item.spring.to({ progress }, { lag: Math.max(0.001, trail * depth) });
				item.frame = this.frame;
				const u = Math.max(n + shift - item.follow.progress, ahead + 1 / (1 + S.gap / 100));
				ahead = u;
				// a trailing picture still behind the near end isn't drawn yet
				if (u < -near) continue;
				item.drawn = this.frame;
				this.stage.place(item.picture, u, turn, side ? 1 : -1);
				item.shown = true;
			}

			for (const item of items) {
				if (item.shown && item.drawn !== this.frame) {
					item.shown = false;
					this.stage.hide(item.picture);
				}
			}
		}

		this.stage.render();
	}
}
