// Holding the pointer down flies forward fast (04): a spring eases the extra speed in (lag: `boostLag`) and
// out again (lag: `slowLag`, longer, so letting go settles gradually), no rebound, and js/demo.js adds it to
// the travel each frame. First it winds up: for `windupTime` seconds it pulls back (`windup` pictures per
// second, the other way), then launches. The view's streaks wait too: `streakDelay` seconds after the
// launch they ease in (0 to 1), so the grid is first seen flying forward, sharp. gsap is a global.

import { createSpring } from './spring.js';
import { reducedMotion } from './utils.js';

// A press is a hold once it has lasted HOLD seconds: a click, let go before then, does nothing
const HOLD = 0.2;

// settings: the variation's, with `boost` (pictures per second), `boostLag`, `slowLag`, `windup`,
// `windupTime` and `streakDelay`
export function createBoost(settings) {
	const boost = { speed: 0 };
	const spring = createSpring(boost, { lag: settings.boostLag, restDelta: 0.001 });
	const streak = { on: 0 };
	let pressed = false;
	// whether this hold has launched yet (until then it's winding up)
	let launched = false;
	let held = null;
	let launch = null;
	let streakIn = null;
	// 04's "Press and hold for warp speed", in the middle of the screen: it fades while you hold, and comes
	// back a moment after you let go
	const hint = document.querySelector('.frame__hint');

	const release = () => {
		held?.kill();
		if (!pressed) return;
		pressed = false;
		if (hint) gsap.to(hint, { autoAlpha: 1, duration: 0.8, delay: 1, ease: 'power2.out', overwrite: true });
		// let go during the wind-up: the pull back ends as quickly as it came, so the grid doesn't drift back
		const windingUp = !launched;
		launch?.kill();
		// let go before the streaks came in: they stay off; once coming in, they finish, then fade with
		// the speed
		if (streakIn && streakIn.progress() === 0) streakIn.kill();
		// config() changes the lag mid-motion, keeping the speed it has
		spring.config({ lag: windingUp ? settings.windupTime / 3 : (settings.slowLag ?? settings.boostLag) });
		spring.to({ speed: 0 });
	};

	const hold = () => {
		pressed = true;
		launched = false;
		if (hint) gsap.to(hint, { autoAlpha: 0, duration: 0.3, ease: 'power2.out', overwrite: true });
		// a hold while still streaking from the last one: the streaks go before it pulls back
		streakIn = gsap.to(streak, { on: 0, duration: 0.15, ease: 'power1.out', overwrite: true });
		const go = () => {
			launched = true;
			spring.config({ lag: settings.boostLag });
			spring.to({ speed: settings.boost });
			streakIn = gsap.to(streak, { on: 1, delay: settings.streakDelay ?? 0, duration: 0.5, ease: 'power2.in', overwrite: true });
		};
		if (!settings.windup || !settings.windupTime) return go();
		// The wind-up: a quick pull back (a short lag, so it's there at once), then the launch
		spring.config({ lag: settings.windupTime / 3 });
		spring.to({ speed: -settings.windup });
		launch?.kill();
		launch = gsap.delayedCall(settings.windupTime, () => pressed && go());
	};

	return {
		// pictures per second, to add to the travel
		get speed() {
			return boost.speed;
		},
		// the same once the streaks are on, for the view that streaks with it
		get streaks() {
			return boost.speed * streak.on;
		},

		// A setting changed. The boost's own are taken mid-flight (config() changes the spring's lag, keeping
		// where it is and its speed); returns whether it was one of them.
		change(key, value) {
			if (key === 'boostLag') pressed && spring.config({ lag: value });
			else if (key === 'slowLag') !pressed && spring.config({ lag: value });
			else if (key === 'boost') pressed && spring.to({ speed: value });
			else return false;
			return true;
		},

		// From here on: while the pointer is held down anywhere but on a link or the panel
		start() {
			window.addEventListener('pointerdown', (event) => {
				if (reducedMotion.matches || event.button !== 0 || event.target.closest('a, button, input, label, .panel')) return;
				held?.kill();
				held = gsap.delayedCall(HOLD, hold);
			});
			window.addEventListener('pointerup', release);
			window.addEventListener('pointercancel', release);
			window.addEventListener('blur', release);
		},
	};
}
