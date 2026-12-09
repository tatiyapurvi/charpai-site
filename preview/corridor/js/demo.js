// The start-up variations 01 and 03–12 share: Lenis turns the wheel and touch into an endless scroll, the
// corridor (or the field, the walls, the walk…) glides after it on a spring (js/spring.js), springs ease the
// settings and the pointer too, and the variation's stage draws the pictures with three.js. gsap and Lenis
// are globals from the script tags.
//
// How it moves
//   new Lenis({ infinite: true })            the wheel and touch scroll the page for ever, looping past either end
//   lenis.targetScroll                       where the scroll is heading, which the corridor follows
//   the arrow keys, Page Up/Down, space      the same travel, a picture (or four) at a time
//   gsap.ticker                              each frame: Lenis, then the corridor
//   createSpring(view) + spring.to()         the corridor's movement: one continuous glide after the target
//   spring.config({ lag })                   the panel's "smooth", changed mid-glide
//   spring.getVelocity('progress')           how fast it's gliding, for the settings that answer to speed
//   spring.to({ progress }, { lag })         each picture's own spring: more lag further from the end you scroll towards
//   spring.jump()                            a picture coming into the corridor starts at its place, at rest
//   createSpring(live) + spring.to()         the settings: a slider drag keeps moving the goal, the corridor follows
//   createSpring(pointer) + spring.to()      the vanishing point (on 03, the field) following the pointer, or a phone's tilt

import { Corridor } from './corridor.js';
import { createPanel } from './panel.js';
import { createSpring } from './spring.js';
import { followTilt } from './tilt.js';
import { mod, reducedMotion } from './utils.js';

// The scroll speed a view takes as full speed (its `speed` is 1 there), px a second
const FULL_SPEED = 4000;
// With the `snap` setting on, the scroll settles once it has been still for this long, ms
const SETTLE = 150;
// The keys that move the corridor, in pictures (Shift + space goes back)
const KEYS = { ArrowDown: 1, ArrowUp: -1, PageDown: 4, PageUp: -4, ' ': 4 };

// settings: the variation's defaults, changed by the panel; groups: its panel's controls; createStage: its
// stage (js/circles.js, js/spiral.js, js/field.js…); view: what places the pictures on that stage as the
// scroll moves (Corridor, or another js/view.js View); size: elements (per row, for the Corridor);
// onSetting: what else the variation does when a setting changes (key, value), on the page around the
// corridor; boost: js/boost.js's createBoost, when holding the pointer down flies forward (04); arrival:
// the ease of the corridor's glide in from a few pictures back once it's loaded (07's eases in from rest,
// so its prints don't start flipping at full speed), or false for none (06's walls start at rest); from:
// where it glides in from, in pictures (-5: a few back, so it moves forwards into place; 09's +3: a few
// ahead, so it walks back into place); arrivalTime: how long the glide takes, s. pointerFrom: where the
// pointer seems to be as the page opens ({ x, y }, −1…1 from the middle, as the pointer's place is given):
// the corridor starts shaped as if the pointer were there and, as it glides into place, the pointer seems
// to move to the middle with it, so the corridor eases back the way it does when you move the mouse there
// (08: from the left edge, so its bend shows it follows the pointer). The first real move takes over.
// A `snap` setting (07's, a checkbox: 1 or 0) makes the scroll settle on a whole picture once it stops.
// Returns set(key, value): a setting changed from the page around the corridor, as the panel would.
export function runDemo({ settings, groups, createStage, view: View = Corridor, size, onSetting, boost: createBoost, arrival = 'power3.out', from = -5, arrivalTime = 2.4, pointerFrom }) {
	// with reduced motion the pictures don't trail each other either
	if (reducedMotion.matches && 'trail' in settings) settings.trail = 0;
	// The values the corridor is drawn with. When a setting changes, a spring eases these towards it, so
	// the corridor reshapes instead of jumping.
	const live = { ...settings };

	const corridorEl = document.querySelector('[data-corridor]');
	const images = [...corridorEl.querySelectorAll('.corridor__img')];
	// made by start(), once the stage is ready
	let corridor = null;
	let follow = null;
	const boost = createBoost?.(settings);

	// Lenis scrolls the page itself, the wheel and touch (`syncTouch`) alike, and `infinite: true` loops
	// it: the scroll goes on past the bottom and the top. The corridor is fixed, so every screen of the
	// page looks the same and the loop doesn't show. Lenis follows reduced motion by itself. The settings
	// panel scrolls on its own.
	const lenis = new Lenis({
		infinite: true,
		syncTouch: true,
		prevent: (node) => node.classList?.contains('panel'),
	});

	// How far the corridor is heading, in pictures. It adds up the steps of Lenis's `targetScroll` (where
	// the scroll is going: the wheel's sum, a swipe's, or the page's own scroll for the scrollbar) rather
	// than reading a position, so it doesn't jump when the page loops or when "scroll per picture" changes.
	// Each step is counted modulo the page's length: looping round (a whole length), or the target coming
	// back within the page (a whole number of lengths), adds nothing.
	let loop = 0;
	const measure = () => (loop = document.documentElement.scrollHeight - window.innerHeight);
	measure();
	let travel = 0;
	let lastTarget = lenis.targetScroll;
	let lastFrame = null;
	// The arrival: the corridor starts `from` pictures away (a few back, by default) and glides to its place
	const arrives = arrival && !reducedMotion.matches;
	const intro = { offset: arrives ? from : 0 };
	// With the `snap` setting on: when the scroll last moved (ms) and which way, to settle once it has been
	// still for SETTLE ms
	let lastMove = 0;
	let heading = 0;

	// The scroll indicator (06's), faded out once the scroll has moved a little: px scrolled until then
	const scrollHint = document.querySelector('.frame__scroll');
	let scrolled = 0;
	const moved = (px) => {
		lastMove = performance.now();
		heading = Math.sign(px);
		if (scrollHint && scrolled <= 40 && (scrolled += Math.abs(px)) > 40) {
			gsap.to(scrollHint, { autoAlpha: 0, duration: 0.8, ease: 'power2.out' });
		}
	};

	// The corridor glides after the target on a spring: a new goal whenever the target moves, and .to()
	// carries on from where it is with its speed. It follows the target and not the page's scroll
	// position, which is in whole pixels: at the slow end of a glide that moves a pixel every few frames,
	// and the corridor, which magnifies it, would move in steps. The spring's lag is the panel's "smooth";
	// no rebound. The count is in pictures, so restDelta is small.
	const view = { progress: 0 };
	const glide = createSpring(view, { lag: settings.smooth, restDelta: 0.0001 });

	const frame = () => {
		const target = lenis.targetScroll;
		let delta = target - lastTarget;
		lastTarget = target;
		if (loop > 0) delta = mod(delta + loop / 2, loop) - loop / 2;
		const now = performance.now();
		const flying = Math.abs(boost?.speed ?? 0) > 0.0001;
		// Settling: still for a moment, the travel goes on to the next whole picture the way it was going
		// (back, if it had barely started: under 0.15 of a picture; the nearest, when the setting has just
		// been switched on), and the glide takes it there
		if (delta) {
			moved(delta);
		} else if (settings.snap >= 0.5 && lastMove && now - lastMove > SETTLE && !flying) {
			lastMove = 0;
			const whole = heading > 0 ? Math.ceil(travel - 0.15) : heading < 0 ? Math.floor(travel + 0.15) : Math.round(travel);
			if (whole !== travel) {
				travel = whole;
				glide.to({ progress: travel });
			}
		}
		// seconds since the last frame, at most a tenth (after a hidden tab, say)
		const elapsed = lastFrame === null ? 0 : Math.min((now - lastFrame) / 1000, 0.1);
		lastFrame = now;
		if (delta || flying) {
			travel += delta / settings.distance + (boost?.speed ?? 0) * elapsed;
			glide.to({ progress: travel });
		}
		// How fast the corridor is gliding, as a share of FULL_SPEED (below 0 scrolling back), for the
		// settings that answer to speed; and the boost's speed, pictures per second, once its streaks are on
		corridor.speed = (glide.getVelocity('progress') * settings.distance) / FULL_SPEED;
		if (boost) corridor.warp = boost.streaks;
		corridor.render(view.progress + intro.offset);
	};

	// The keys move the same travel, so they go round for ever as the wheel does, where the browser's own
	// would stop at the page's end: the arrows a picture, Page Up and Down and the space bar four. In the
	// panel and on a control they stay the browser's.
	window.addEventListener('keydown', (event) => {
		const pictures = KEYS[event.key];
		if (!pictures || event.metaKey || event.ctrlKey || event.altKey || event.target.closest?.('.panel, input, textarea, select, button')) return;
		event.preventDefault();
		const steps = event.key === ' ' && event.shiftKey ? -pictures : pictures;
		moved(steps * settings.distance);
		travel += steps;
		glide.to({ progress: travel });
	});

	window.addEventListener('resize', () => {
		measure();
		corridor?.resize();
	});

	// A spring on live eases the corridor towards each new setting. A slider sends a new goal on every step
	// of a drag, and .to() takes it from wherever the corridor is, keeping its speed, where a tween would
	// start over on every step. The values aren't pixels (a ratio, percentages), so restDelta is small, or
	// they'd land with a visible last step. Springs follow reduced motion by themselves (js/spring.js).
	const reshape = createSpring(live, { lag: 0.5, restDelta: 0.0001 });

	// The settings that aren't eased: what a change of each does instead
	const direct = {
		// read every frame
		distance: () => {},
		// config() changes the spring's lag mid-glide, keeping where it is and its speed
		smooth: (value) => glide.config({ lag: value }),
		followLag: (value) => follow?.config({ lag: value }),
		// switched on, the scroll settles where it is (after SETTLE ms, as when it stops)
		snap: (value) => value && ((lastMove = performance.now()), (heading = 0)),
	};
	const change = (key, value) => {
		settings[key] = value;
		onSetting?.(key, value);
		if (boost?.change(key, value)) return;
		if (direct[key]) direct[key](value);
		// before the corridor is there (a setting from the page's link), nothing to ease from
		else if (corridor) reshape.to({ [key]: value });
		else reshape.jump({ [key]: value });
	};
	const showSettings = createPanel(settings, groups, change);

	// The stage (textures uploaded, every shader compiled) and the corridor on it, behind the loader, so
	// nothing pops in or stalls later. Without WebGPU or WebGL 2 the pictures stay a plain list.
	const start = async () => {
		try {
			const stage = await createStage(corridorEl.querySelector('.corridor__canvas'), images);
			corridor = new View(images.length, stage, live, size);
			frame();
			await stage.compile();
		} catch (error) {
			document.documentElement.classList.add('no-webgl');
			document.body.classList.remove('loading');
			console.warn('The corridor needs WebGPU or WebGL 2:', error);
			return;
		}

		// Each frame Lenis moves the scroll on, then the corridor reads where it's heading. Lenis runs on
		// GSAP's ticker, which keeps its own time (no catching up after a dropped frame).
		gsap.ticker.add((time) => {
			lenis.raf(time * 1000);
			frame();
		});
		gsap.ticker.lagSmoothing(0);

		// The vanishing point follows the pointer, when the "origin follows pointer" setting is above 0
		// (on 03, the field moves away from it): a spring on the pointer's place, a new goal on every move,
		// with a lag of 1, or the one the variation's `followLag` setting gives, and no rebound. On a phone
		// its tilt takes the pointer's place (js/tilt.js), and a finger's moves are left out from then on.
		follow = createSpring(corridor.pointer, { lag: settings.followLag ?? 1, restDelta: 0.0001 });
		// The opening move (`pointerFrom`): the pointer starts there and moves to the middle in one flow with
		// the arrival, the same time and ease, so the corridor straightens as it glides into place. Not with
		// reduced motion.
		let sweep = null;
		if (pointerFrom && !reducedMotion.matches) {
			const goal = { x: 0, y: 0, ...pointerFrom };
			follow.jump(goal);
			sweep = gsap.to(goal, {
				x: 0,
				y: 0,
				duration: arrives ? arrivalTime : 1.6,
				ease: arrives ? arrival : 'power2.inOut',
				onUpdate: () => follow.jump(goal),
				onComplete: () => (sweep = null),
			});
		}
		const stopSweep = () => {
			sweep?.kill();
			sweep = null;
		};
		let tilting = false;
		window.addEventListener('pointermove', (event) => {
			if (reducedMotion.matches || (tilting && event.pointerType !== 'mouse')) return;
			stopSweep();
			follow.to({
				x: (event.clientX / window.innerWidth) * 2 - 1,
				y: (event.clientY / window.innerHeight) * 2 - 1,
			});
		});
		followTilt((x, y) => {
			// while the opening move runs, a phone held still leaves it be; tilting it takes over
			if (sweep && Math.hypot(x, y) < 0.1) return;
			stopSweep();
			tilting = true;
			follow.to({ x, y });
		});

		boost?.start();

		document.body.classList.remove('loading');
		gsap.from(corridorEl, { opacity: 0, duration: 1.4, ease: 'power2.out' });
		if (arrives) gsap.to(intro, { offset: 0, duration: arrivalTime, ease: arrival });
	};
	start();

	return {
		set(key, value) {
			change(key, value);
			showSettings();
		},
	};
}
