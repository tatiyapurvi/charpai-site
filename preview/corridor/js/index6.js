// Variation 06: flying through walls of pictures that fold open like folding screens as you reach them
// (js/pleats.js). The scroll, the springs and the panel are js/demo.js's.

import { runDemo } from './demo.js';
import { createStage, Pleats } from './pleats.js';
import { RATIOS } from './panel.js';

// The settings the panel changes. Lengths are relative to the screen so the walls keep their look at any size.
const SETTINGS = {
	// px: the camera's distance from a wall at rest, where its pictures are drawn at their own size
	perspective: 900,
	// %: where the walls vanish (perspective-origin)
	originX: 50,
	originY: 50,
	// how far the camera moves across with the pointer, % of the screen
	follow: 3,
	// how many columns across a landscape screen, half folding to each side (fewer on a portrait one)
	columns: 6,
	// a picture's width / height (each image is cropped to fill it)
	ratio: 3 / 2,
	// between pictures, % of a column
	gap: 0,
	// how far each panel turns when the wall is fully open, degrees (90: edge-on)
	angle: 51,
	// where a wall starts to open, and where it's fully open, % of the perspective from the camera
	opens: 100,
	open: 40,
	// whether every other wall folds the other way, its rows up and down instead of its columns sideways
	// (1) or they all fold sideways (0)
	alternate: 1,
	// the depth between one wall and the next, % of the perspective
	spacing: 110,
	// how many walls are drawn behind the one at rest
	walls: 3,
	// how strongly the panels are lit by their angle, %
	light: 60,
	// px of scrolling that fly through one wall
	distance: 1690,
	// the lag of the spring the walls glide on after the scroll: higher catches up more slowly
	smooth: 0.6,
	// how far every wall opens at full scroll speed, % of fully open (0: they don't answer to speed)
	speedFold: 0,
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
		'walls',
		[
			['columns', 'columns', 2, 8, 2],
			['ratio', 'ratio', RATIOS],
			['gap', 'gap', 0, 20, 1, '%'],
			['spacing', 'spacing', 40, 300, 1, '%'],
			['visible walls', 'walls', 1, 4, 1],
		],
	],
	[
		'folding',
		[
			['fold angle', 'angle', 20, 90, 1, '°'],
			['starts opening at', 'opens', 30, 200, 1, '%'],
			['fully open at', 'open', 0, 90, 1, '%'],
			['every other wall up and down', 'alternate', 'checkbox'],
			['light', 'light', 0, 100, 1, '%'],
		],
	],
	[
		'scroll',
		[
			['scroll per wall', 'distance', 100, 2000, 10, 'px'],
			['smooth', 'smooth', 0.05, 1.5, 0.05],
			['open with speed', 'speedFold', 0, 100, 1, '%'],
		],
	],
];

// No arrival: the first wall is there at rest, the indicator at the bottom asks for the scroll
runDemo({ settings: SETTINGS, groups: GROUPS, createStage, view: Pleats, arrival: false });
