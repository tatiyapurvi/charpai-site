// On a phone or a tablet, tilting it does what moving the pointer does on a desktop: it moves the vanishing
// point (or turns your head). The way it's held when the first reading comes in is the middle; TILT degrees
// from there, either way, is the screen's edge.

import { reducedMotion } from './utils.js';

const TILT = 20;
const clamp = (value) => Math.max(-1, Math.min(1, value));

// onTilt(x, y): −1…1 from the middle of the screen, as the pointer's place is given
export function followTilt(onTilt) {
	if (!window.DeviceOrientationEvent || !window.matchMedia('(pointer: coarse)').matches) return;
	let rest = null;
	const read = (event) => {
		if (event.beta === null || event.gamma === null || reducedMotion.matches) return;
		// The tilt across and up the screen as it's held: gamma (side to side) and beta (front to back) are
		// the device's own, so they swap with the screen's turn
		const turned = screen.orientation?.angle ?? ((window.orientation ?? 0) + 360) % 360;
		const [across, up] =
			turned === 90 ? [event.beta, -event.gamma] : turned === 270 ? [-event.beta, event.gamma] : turned === 180 ? [-event.gamma, -event.beta] : [event.gamma, event.beta];
		// a new middle when the screen turns
		if (rest?.turned !== turned) rest = { turned, across, up };
		onTilt(clamp((across - rest.across) / TILT), clamp((up - rest.up) / TILT));
	};
	const listen = () => {
		window.removeEventListener('deviceorientation', read);
		window.addEventListener('deviceorientation', read);
	};
	listen();

	// iOS sends no readings until it's allowed to, and asks only from a tap: from the first tap on the page
	// that can ask, unless readings are already coming in, until it's answered
	if (typeof DeviceOrientationEvent.requestPermission !== 'function') return;
	const ask = () => {
		if (rest) return window.removeEventListener('pointerup', ask);
		DeviceOrientationEvent.requestPermission()
			.then((answer) => {
				if (answer === 'prompt') return;
				window.removeEventListener('pointerup', ask);
				if (answer === 'granted') listen();
			})
			.catch(() => {});
	};
	window.addEventListener('pointerup', ask);
}
