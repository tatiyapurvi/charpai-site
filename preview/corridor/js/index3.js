// Variation 03: a field of pictures with a depth of field (js/field.js). The scroll, the springs and the
// panel are js/demo.js's.

import { runDemo } from './demo.js';
import { createStage, Field } from './field.js';

// The settings the panel changes. Lengths are relative to the screen so the field keeps its look at any
// size.
const SETTINGS = {
	// px: the camera's distance from the plane where something is drawn at its own size
	perspective: 800,
	// %: where the field vanishes (perspective-origin)
	originX: 50,
	originY: 50,
	// how far the whole field moves away from the pointer, % of the screen (at its edges)
	follow: 4,
	// the lag of the spring the field follows the pointer on: higher catches up more slowly
	followLag: 0.4,
	// a picture's size where it's drawn at its own size (`perspective` px from the camera), % of the
	// screen's shorter side (the side of a square of the same area, so portraits and landscapes match)
	size: 24,
	// % of the pictures that are landscape; the rest are portrait
	landscapes: 40,
	// how far across the screen the pictures spread where they're drawn at their own size, %
	spread: 133,
	// the depth between one picture and the next, % of the screen's height
	spacing: 9,
	// where the sharp band's middle is, % of the depth from the camera
	focus: 35,
	// how deep the sharp band is, % of the depth
	range: 26,
	// how blurred a picture is at the far end and just before the camera, % of its size
	blur: 10,
	// how many pictures there are from the camera to the far end
	depth: 40,
	// px of scrolling that move the field by one picture
	distance: 40,
	// the lag of the spring the field glides on after the scroll: higher catches up more slowly
	smooth: 0.5,
	// how blurred every picture gets at full scroll speed, % of its size (0: they don't answer to speed)
	speedBlur: 0,
};

// The panel's controls: [label, key, min, max, step, unit]
const GROUPS = [
	[
		'field',
		[
			['perspective', 'perspective', 200, 2000, 10, 'px'],
			['perspective origin x', 'originX', 0, 100, 1, '%'],
			['perspective origin y', 'originY', 0, 100, 1, '%'],
			['follows pointer', 'follow', 0, 20, 0.5, '%'],
			['follow smooth', 'followLag', 0.05, 1.5, 0.05],
		],
	],
	[
		'pictures',
		[
			['size', 'size', 5, 80, 1, '%'],
			['landscapes', 'landscapes', 0, 100, 1, '%'],
			['spread', 'spread', 20, 300, 1, '%'],
			['spacing', 'spacing', 1, 30, 0.5, '%'],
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
			['visible depth', 'depth', 8, 79, 1],
			['scroll per picture', 'distance', 10, 400, 5, 'px'],
			['smooth', 'smooth', 0.05, 1.5, 0.05],
			['blur with speed', 'speedBlur', 0, 20, 0.5, '%'],
		],
	],
];

// 80 elements: twice the images, more than the pictures drawn at once (79 at most)
runDemo({ settings: SETTINGS, groups: GROUPS, createStage, view: Field, size: 80 });
