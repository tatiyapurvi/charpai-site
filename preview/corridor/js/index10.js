// Variation 10: easels. Walking through an open gallery hall whose pictures stand free on glass panels in
// staggered rows, after Lina Bo Bardi's crystal easels at MASP (js/easels.js). The scroll, the springs and the
// panel are js/demo.js's.

import { runDemo } from './demo.js';
import { createStage, Easels } from './easels.js';
import { RATIOS } from './panel.js';

// The settings the panel changes. Lengths are relative to the screen so the hall keeps its look at any size.
const SETTINGS = {
	// px: the camera's distance from the row at rest, whose pictures are drawn at their own size
	perspective: 900,
	// %: where the hall vanishes (perspective-origin): your eye, at the pictures' middle height
	originX: 50,
	originY: 50,
	// how far the pointer turns your head, degrees
	look: 20,
	// how many easels across a row (one fewer on every other row, for the aisle)
	columns: 6,
	// a picture's width / height (each image is cropped to fill it)
	ratio: 4 / 5,
	// how tall the pictures are, % of the screen's height (each a little taller or shorter)
	size: 30,
	// between the easels of a row, % of a picture's width
	gap: 90,
	// the hall's height, % of a picture's height
	height: 340,
	// the depth between one row and the next, % of the perspective
	spacing: 80,
	// how many rows are drawn ahead
	rows: 10,
	// how much the glass panels show, %
	glass: 60,
	// how much the floor reflects, %
	reflection: 45,
	// how dark the hall gets at its far end, %
	darkness: 80,
	// px of scrolling that walk you one row on
	distance: 600,
	// the lag of the spring the walk glides on after the scroll: higher catches up more slowly
	smooth: 0.6,
	// how much wider the view gets at full scroll speed, % (0: it doesn't answer to speed)
	speedWiden: 0,
};

// The panel's controls: [label, key, min, max, step, unit], or [label, key, choices]
const GROUPS = [
	[
		'camera',
		[
			['perspective', 'perspective', 300, 2000, 10, 'px'],
			['perspective origin x', 'originX', 0, 100, 1, '%'],
			['perspective origin y', 'originY', 0, 100, 1, '%'],
			['look around', 'look', 0, 40, 1, '°'],
		],
	],
	[
		'easels',
		[
			['columns', 'columns', 2, 8, 2],
			['ratio', 'ratio', RATIOS],
			['size', 'size', 10, 60, 1, '%'],
			['gap', 'gap', 30, 300, 1, '%'],
			['spacing', 'spacing', 30, 250, 1, '%'],
			['rows ahead', 'rows', 2, 11, 1],
			['glass', 'glass', 0, 100, 1, '%'],
		],
	],
	[
		'hall',
		[
			['height', 'height', 220, 600, 1, '%'],
			['reflection', 'reflection', 0, 100, 1, '%'],
			['darkness', 'darkness', 0, 100, 1, '%'],
		],
	],
	[
		'scroll',
		[
			['scroll per row', 'distance', 100, 2000, 10, 'px'],
			['smooth', 'smooth', 0.05, 1.5, 0.05],
			['wider with speed', 'speedWiden', 0, 60, 1, '%'],
		],
	],
];

// The arrival: a slow walk in from 3 rows back, easing in and out (expo)
runDemo({ settings: SETTINGS, groups: GROUPS, createStage, view: Easels, arrival: 'expo.inOut', from: -3, arrivalTime: 4 });
