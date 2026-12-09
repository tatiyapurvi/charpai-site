// Variation 11: hills. Walking through an open white gallery whose floor and ceiling rise and fall in gentle
// hills, past curved walls hung with pictures, after SANAA's Rolex Learning Center (js/hills.js). The
// scroll, the springs and the panel are js/demo.js's.

import { runDemo } from './demo.js';
import { createStage, Hills } from './hills.js';
import { RATIOS } from './panel.js';

// The settings the panel changes. Lengths are relative to the screen so the gallery keeps its look at any
// size.
const SETTINGS = {
	// px: the camera's distance from the wall at your stop, whose pictures are drawn at their own size
	perspective: 900,
	// %: where the gallery vanishes (perspective-origin): your eye, at the pictures' middle height
	originX: 50,
	originY: 50,
	// how far the pointer turns your head, degrees
	look: 15,
	// how far the walls stand either side of the way, % of the screen's width
	width: 60,
	// how high the hills rise and how deep they fall, % of the spacing between walls (so they're as steep at
	// any spacing)
	hills: 17,
	// how far the way weaves from side to side, % of the spacing between walls (as sharp a weave at any
	// spacing)
	weave: 29,
	// from the floor to the ceiling, % of a picture's height
	hall: 340,
	// how tall the walls are, % of a picture's height
	walls: 210,
	// how far each wall curves, degrees of arc
	curve: 50,
	// how far each wall is turned towards you, degrees
	facing: 30,
	// the depth between one wall and the next (left, then right), % of the perspective
	spacing: 100,
	// pictures on a wall
	pictures: 2,
	// a picture's width / height (each image is cropped to fill it)
	ratio: 3 / 4,
	// how tall the pictures are, % of the screen's height (or of 1.2 × its width, if that's less)
	size: 40,
	// how many walls are drawn ahead
	ahead: 9,
	// px of scrolling that walk you from one wall to the next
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
		'gallery',
		[
			['hills', 'hills', 0, 60, 1, '%'],
			['weave', 'weave', 0, 70, 1, '%'],
			['ceiling height', 'hall', 220, 600, 1, '%'],
			['walls ahead', 'ahead', 2, 12, 1],
		],
	],
	[
		'walls',
		[
			['width apart', 'width', 30, 120, 1, '%'],
			['height', 'walls', 130, 320, 1, '%'],
			['curve', 'curve', 0, 120, 1, '°'],
			['facing you', 'facing', 0, 70, 1, '°'],
			['spacing', 'spacing', 30, 200, 1, '%'],
		],
	],
	[
		'pictures',
		[
			['per wall', 'pictures', 1, 4, 1],
			['ratio', 'ratio', RATIOS],
			['size', 'size', 15, 70, 1, '%'],
		],
	],
	[
		'scroll',
		[
			['scroll per wall', 'distance', 100, 2000, 10, 'px'],
			['smooth', 'smooth', 0.05, 1.5, 0.05],
			['wider with speed', 'speedWiden', 0, 60, 1, '%'],
		],
	],
];

// The gallery is white and fades into white: the frame and panel are dark (css/base.css, css/panel.css:
// .is-room, as on 08 with its room on and 09), and the page behind is the haze's white (.is-haze)
document.documentElement.classList.add('is-room', 'is-haze');

// The arrival: a slow walk in from 3 walls back, easing in and out (expo)
runDemo({ settings: SETTINGS, groups: GROUPS, createStage, view: Hills, arrival: 'expo.inOut', from: -3, arrivalTime: 4 });
