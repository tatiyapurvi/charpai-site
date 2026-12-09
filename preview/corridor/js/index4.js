// Variation 04: 03's field flown through like a tunnel that bends towards the pointer (js/tunnel.js), on
// 03's stage (js/field.js). The scroll, the springs and the panel are js/demo.js's; holding the pointer down
// to fly fast is js/boost.js's.

import { createBoost } from './boost.js';
import { runDemo } from './demo.js';
import { createStage as createFieldStage } from './field.js';
import { Tunnel } from './tunnel.js';

// 03's stage, with the pictures streaking at speed
const createStage = (canvas, images) => createFieldStage(canvas, images, { streaks: true, bows: true });

// The settings the panel changes. Lengths are relative to the screen so the tunnel keeps its look at any
// size. This one answers to speed as it is: the pictures bow with it (`bow`), and streak when it's held.
const SETTINGS = {
	// px: the camera's distance from the plane where something is drawn at its own size
	perspective: 800,
	// %: where the tunnel vanishes (perspective-origin)
	originX: 50,
	originY: 50,
	// how far the tunnel bends towards the pointer: at the far end, % of the way to the screen's edge
	curve: 70,
	// the lag of the spring the bend follows the pointer on: higher turns more slowly
	followLag: 0.6,
	// the middle of the tunnel kept clear of pictures, % of its width
	hollow: 80,
	// a picture's size where it's drawn at its own size (`perspective` px from the camera), % of the
	// screen's shorter side (the side of a square of the same area, so portraits and landscapes match)
	size: 16,
	// % of the pictures that are landscape; the rest are portrait
	landscapes: 40,
	// how wide the tunnel is where pictures are drawn at their own size, % of the screen
	spread: 100,
	// the depth between one picture and the next, % of the screen's height
	spacing: 5,
	// how far the pictures bow like paper as they fly, %: their sides sweep back with the speed
	bow: 60,
	// how much they spring past and wobble when the speed changes (a warp starting or ending), %
	wobble: 60,
	// where the sharp band's middle is, % of the depth from the camera
	focus: 35,
	// how deep the sharp band is, % of the depth
	range: 26,
	// how blurred a picture is at the far end and just before the camera, % of its size
	blur: 10,
	// how many pictures there are from the camera to the far end
	depth: 110,
	// px of scrolling that move the tunnel by one picture
	distance: 30,
	// the lag of the spring the tunnel glides on after the scroll: higher catches up more slowly
	smooth: 0.5,
	// pictures per second added while the pointer is held down
	boost: 500,
	// before it speeds up it winds up: pulls back at this many pictures per second (0: none)…
	windup: 30,
	// …for this many seconds
	windupTime: 0.35,
	// the lag of the spring that speeds up: higher takes longer
	boostLag: 0.6,
	// the lag of the spring that slows down again after letting go: higher settles more gradually
	slowLag: 1.6,
	// how long everything smears over at speed, ms: the longer, the longer the streaks (0: none)
	streak: 40,
	// seconds after the launch before the streaks come in, so the grid is first seen flying forward
	streakDelay: 0.2,
};

// The panel's controls: [label, key, min, max, step, unit]
const GROUPS = [
	[
		'tunnel',
		[
			['perspective', 'perspective', 200, 2000, 10, 'px'],
			['perspective origin x', 'originX', 0, 100, 1, '%'],
			['perspective origin y', 'originY', 0, 100, 1, '%'],
			['curve', 'curve', 0, 150, 1, '%'],
			['curve smooth', 'followLag', 0.05, 2, 0.05],
			['hollow', 'hollow', 0, 90, 1, '%'],
		],
	],
	[
		'pictures',
		[
			['size', 'size', 5, 80, 1, '%'],
			['landscapes', 'landscapes', 0, 100, 1, '%'],
			['spread', 'spread', 20, 300, 1, '%'],
			['spacing', 'spacing', 1, 30, 0.5, '%'],
			['bow', 'bow', 0, 100, 1, '%'],
			['elastic', 'wobble', 0, 100, 1, '%'],
		],
	],
	[
		'focus',
		[
			['focus', 'focus', 5, 95, 1, '%'],
			['sharp range', 'range', 0, 90, 1, '%'],
			['blur', 'blur', 0, 30, 0.5, '%'],
		],
	],
	[
		'scroll',
		[
			['visible depth', 'depth', 20, 159, 1],
			['scroll per picture', 'distance', 10, 400, 5, 'px'],
			['smooth', 'smooth', 0.05, 1.5, 0.05],
			['speed when held', 'boost', 0, 1500, 10, '/s'],
			['pull back', 'windup', 0, 100, 1, '/s'],
			['pull back time', 'windupTime', 0.05, 1, 0.05, 's'],
			['speed-up smooth', 'boostLag', 0.05, 2, 0.05],
			['slow-down smooth', 'slowLag', 0.05, 4, 0.05],
			['streak', 'streak', 0, 120, 1, 'ms'],
			['streak delay', 'streakDelay', 0, 1.5, 0.05, 's'],
		],
	],
];

// 160 elements: four times the images, more than the pictures drawn at once (159 at most)
runDemo({ settings: SETTINGS, groups: GROUPS, createStage, view: Tunnel, size: 160, boost: createBoost });
