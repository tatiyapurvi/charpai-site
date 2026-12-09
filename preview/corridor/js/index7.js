// Variation 07: riffling through rows of prints standing one behind another, each falling towards you as
// you pass it (js/riffle.js). The scroll, the springs and the panel are js/demo.js's.

import { runDemo } from './demo.js';
import { createStage, Riffle } from './riffle.js';
import { RATIOS } from './panel.js';

// The settings the panel changes. Lengths are relative to the screen so the rows keep their look at any size.
const SETTINGS = {
	// px: the camera's distance from the print you're at, which is drawn at its own size
	perspective: 1000,
	// %: where the rows vanish (perspective-origin); high up, so the prints ahead show their tops
	originX: 50,
	originY: 18,
	// how far the camera moves across with the pointer, % of the screen
	follow: 0,
	// how many rows side by side (fewer on a narrow screen)
	rows: 3,
	// a print's width / height (each image is cropped to fill it)
	ratio: 4 / 3,
	// how tall the prints are, % of the screen's height (smaller when they wouldn't fit across)
	size: 50,
	// between the rows, % of a print's width
	gap: 40,
	// where the prints stand, % of the screen's height from the bottom
	bottom: 15,
	// the depth between one print and the next, % of the perspective
	spacing: 25,
	// how many prints are drawn after the one you're at
	ahead: 20,
	// how far the prints ahead lean back, degrees
	lean: 40,
	// how dark the farthest print is, %
	darkness: 72,
	// how strongly the prints are lit by their angle, %
	light: 50,
	// how soft the prints are, %: the softer, the more they bow as they turn (0: stiff, flat)
	bow: 100,
	// how much a print springs past and wobbles when it stops turning, %
	wobble: 64,
	// the lag each row has more than the one on its left, s: the flip runs across them like a wave
	rowDelay: 0,
	// px of scrolling that flip one print
	distance: 150,
	// whether the scroll settles on a whole print once it stops, so one always ends up upright (1) or not (0)
	snap: 0,
	// the lag of the spring the rows glide on after the scroll: higher catches up more slowly
	smooth: 1.15,
	// how much further the prints ahead lean back at full scroll speed, degrees (0: they don't answer to
	// speed)
	speedLean: 0,
};

// The panel's controls: [label, key, min, max, step, unit], [label, key, choices] or [label, key, 'checkbox']
const GROUPS = [
	[
		'camera',
		[
			['perspective', 'perspective', 300, 2000, 10, 'px'],
			['perspective origin x', 'originX', 0, 100, 1, '%'],
			['perspective origin y', 'originY', 0, 100, 1, '%'],
			['follows pointer', 'follow', 0, 20, 0.5, '%'],
		],
	],
	[
		'prints',
		[
			['rows', 'rows', 1, 5, 2],
			['ratio', 'ratio', RATIOS],
			['size', 'size', 20, 90, 1, '%'],
			['gap between rows', 'gap', 0, 40, 1, '%'],
			['from the bottom', 'bottom', 0, 40, 1, '%'],
		],
	],
	[
		'stack',
		[
			['spacing', 'spacing', 2, 60, 1, '%'],
			['prints ahead', 'ahead', 1, 20, 1],
			['lean', 'lean', 0, 40, 1, '°'],
			['darkness', 'darkness', 0, 100, 1, '%'],
			['light', 'light', 0, 100, 1, '%'],
		],
	],
	[
		'riffle',
		[
			['bow', 'bow', 0, 100, 1, '%'],
			['elastic', 'wobble', 0, 100, 1, '%'],
			['delay between rows', 'rowDelay', 0, 0.5, 0.01, 's'],
			['scroll per print', 'distance', 30, 1000, 10, 'px'],
			['settle on a whole print', 'snap', 'checkbox'],
			['smooth', 'smooth', 0.05, 1.5, 0.05],
			['lean with speed', 'speedLean', 0, 30, 1, '°'],
		],
	],
];

// The arrival eases in from rest and out again, so the prints don't start flipping (and bowing) at full speed
runDemo({ settings: SETTINGS, groups: GROUPS, createStage, view: Riffle, arrival: 'power2.inOut' });
