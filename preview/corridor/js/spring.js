// Springs: a value that glides after its goal with no rebound, however often the goal moves. A new goal keeps
// the speed the value already has, so a stream of goals (the notches of a mouse wheel, a slider being
// dragged, the pointer) runs together into one glide, where a tween started again on each one would ease in
// from a standstill every time. `lag` sets how slowly it catches up: it covers 90% of the way to a goal
// that stays put in about 0.72 × lag seconds.
//
// Each spring is critically damped (the fastest it can settle without overshooting) and stepped exactly,
// whatever the frame's length, on GSAP's ticker, ahead of everything else in the frame. With reduced motion
// a spring is at its goal at once.
//
//   const spring = createSpring(object, { lag, restDelta, onUpdate })
//   spring.to({ key: goal, … })          a new goal for each key (numbers on the object), keeping its speed
//   spring.to({ key: goal }, { lag })    …with its own lag for this move only
//   spring.config({ lag })               a new lag, mid-glide
//   spring.jump({ key: value, … })       straight there, at rest
//   spring.getVelocity(key)              how fast it's moving, units per second
//   spring.isActive()                    whether it's still moving
//   spring.onRest(callback)              once, when it next comes to rest (at once if it is)
//
// restDelta: how close to its goal, and how slow (in units per 60th of a second), a value is at rest and
// stops; onUpdate(object): after every step, to copy the values somewhere (a three.js object, say).
//
// wobble() is the other kind, for paper and cloth: a spring that swings past its goal and back.

import { reducedMotion } from './utils.js';

// How stiff a spring is: its natural frequency is STIFFNESS / lag, radians per second
const STIFFNESS = 5.4;

// The springs still moving, all stepped once a frame
const moving = new Set();
let ticking = false;
const tick = (time, deltaTime) => {
	// seconds since the last frame, at most a tenth (after a hidden tab, say)
	const dt = Math.min(deltaTime / 1000, 0.1);
	for (const spring of [...moving]) spring.step(dt);
};

const frequency = (lag) => STIFFNESS / Math.max(lag, 0.001);

export function createSpring(object, { lag = 0.5, restDelta = 0.001, onUpdate } = {}) {
	if (!ticking) {
		// first in the frame, so whatever reads a spring that frame sees it stepped
		gsap.ticker.add(tick, false, true);
		ticking = true;
	}
	const goals = {};
	const speeds = {};
	// its own frequency, and the one it's moving with (a move's own lag, or its own)
	let own = frequency(lag);
	let omega = own;
	let waiting = [];

	const settle = () => {
		moving.delete(spring);
		const callbacks = waiting;
		waiting = [];
		for (const callback of callbacks) callback();
	};

	const spring = {
		to(values, { lag } = {}) {
			omega = lag === undefined ? own : frequency(lag);
			if (reducedMotion.matches) return spring.jump(values);
			for (const key in values) {
				goals[key] = values[key];
				speeds[key] ??= 0;
			}
			moving.add(spring);
			return spring;
		},

		jump(values) {
			for (const key in values) {
				object[key] = goals[key] = values[key];
				speeds[key] = 0;
			}
			onUpdate?.(object);
			if (moving.has(spring) && Object.keys(goals).every((key) => object[key] === goals[key] && speeds[key] === 0)) settle();
			return spring;
		},

		config({ lag }) {
			own = omega = frequency(lag);
			return spring;
		},

		getVelocity: (key) => speeds[key] ?? 0,

		isActive: () => moving.has(spring),

		onRest(callback) {
			if (moving.has(spring)) waiting.push(callback);
			else callback();
			return spring;
		},

		// One step of dt seconds, exactly: from x (its distance from the goal) and v (its speed), a
		// critically damped spring is at (x + (v + ωx)t)e^(−ωt) after t seconds, moving at
		// (v − ω(v + ωx)t)e^(−ωt)
		step(dt) {
			const decay = Math.exp(-omega * dt);
			let still = true;
			for (const key in goals) {
				const goal = goals[key];
				const x = object[key] - goal;
				const v = speeds[key];
				const pull = v + omega * x;
				const nextX = (x + pull * dt) * decay;
				const nextV = (v - omega * pull * dt) * decay;
				if (Math.abs(nextX) < restDelta && Math.abs(nextV) / 60 < restDelta) {
					object[key] = goal;
					speeds[key] = 0;
				} else {
					object[key] = goal + nextX;
					speeds[key] = nextV;
					still = false;
				}
			}
			onUpdate?.(object);
			if (still) settle();
		},
	};
	return spring;
}

// A spring that rebounds, for paper and cloth (04's pictures, 07's prints): `body` ({ at, speed }) is pulled
// towards `goal` and slowed by the air, over `elapsed` seconds, in steps of a 240th of a second. stiff: its
// natural frequency, radians per second; damping: 1 settles without swinging past, less swings past and
// wobbles back.
export const wobble = (body, goal, stiff, damping, elapsed) => {
	const steps = Math.ceil(elapsed * 240);
	const dt = elapsed / steps;
	for (let k = 0; k < steps; k++) {
		body.speed += (stiff * stiff * (goal - body.at) - 2 * damping * stiff * body.speed) * dt;
		body.at += body.speed * dt;
	}
};
