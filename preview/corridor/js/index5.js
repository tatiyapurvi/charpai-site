// Variation 05: a grid round a well that follows the pointer, coming up out of it as you scroll down
// (js/drain.js). The scroll, the springs and the panel are js/demo.js's.

import { runDemo } from './demo.js';
import { createStage, Drain } from './drain.js';
import { RATIOS } from './panel.js';

// The settings the panel changes. Lengths are relative to the screen so the well keeps its look at any size.
const SETTINGS = {
	// px: the camera's distance from the wall, where a picture is drawn at its own size
	perspective: 900,
	// how far the well follows the pointer, % of the screen
	follow: 2,
	// how deep the well goes, % of the perspective
	depth: 140,
	// how wide its throat is, % of the screen's shorter side
	throat: 24,
	// the shade inside the well, darker ring by ring towards the middle: at 100 it reaches black at the
	// bottom you can see; above, it's dark further out
	darkness: 134,
	// how far the wall leans back, degrees: seen at an angle, the well shows its depth
	tilt: 30,
	// how many pictures go round a ring
	sectors: 18,
	// a picture's width / height (each image is cropped to fill it)
	ratio: 3 / 2,
	// between pictures, % of a picture
	gap: 0,
	// how much the rings turn, a little more each ring further in (a spiral), degrees per ring
	twist: 6,
	// px of scrolling that bring one ring up out of the well
	distance: 130,
	// the lag of the spring the grid glides on after the scroll: higher catches up more slowly
	smooth: 0.6,
	// how much deeper the well gets at full scroll speed, % (0: it doesn't answer to speed)
	speedDepth: 0,
};

// The panel's controls: [label, key, min, max, step, unit], or [label, key, choices]
const GROUPS = [
	[
		'well',
		[
			['perspective', 'perspective', 300, 2000, 10, 'px'],
			['follows pointer', 'follow', 0, 50, 1, '%'],
			['depth', 'depth', 0, 400, 1, '%'],
			['throat', 'throat', 5, 80, 1, '%'],
			['darkness', 'darkness', 0, 200, 1, '%'],
			['tilt', 'tilt', 0, 70, 1, '°'],
		],
	],
	[
		'grid',
		[
			['pictures per ring', 'sectors', 8, 24, 1],
			['ratio', 'ratio', RATIOS],
			['gap', 'gap', 0, 30, 1, '%'],
			['twist', 'twist', -30, 30, 1, '°'],
		],
	],
	[
		'scroll',
		[
			['scroll per ring', 'distance', 20, 600, 5, 'px'],
			['smooth', 'smooth', 0.05, 1.5, 0.05],
			['deeper with speed', 'speedDepth', 0, 100, 1, '%'],
		],
	],
];

runDemo({ settings: SETTINGS, groups: GROUPS, createStage, view: Drain });
