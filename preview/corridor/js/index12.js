// Variation 12: turns. Walking through a white gallery of straight corridors joined at sharp corners, each
// ending in a large picture that faces you (js/turns.js). The scroll, the springs and the panel are
// js/demo.js's.

import { runDemo } from './demo.js';
import { createStage, Turns } from './turns.js';
import { RATIOS } from './panel.js';

// The settings the panel changes. Lengths are relative to the screen so the gallery keeps its look at any
// size.
const SETTINGS = {
	// px: your distance from the end picture when you stop, which is then drawn at its own size
	perspective: 990,
	// %: where the corridor vanishes (perspective-origin): your eye
	originX: 50,
	originY: 50,
	// how far the pointer turns your head, degrees
	look: 40,
	// the corridors' width, % of the screen's width
	width: 70,
	// the ceiling's height over the upper level's floor, % of a picture's height
	height: 330,
	// a room's length, % of the perspective (each a little longer or shorter)
	roomLength: 190,
	// how sharply the gallery turns at a corner, degrees (left, then right)
	turn: 90,
	// how much that changes from corner to corner, degrees either way
	vary: 20,
	// how long the turn round a corner takes along the walk, % of the corridor's width
	turnWidth: 45,
	// steps in a flight, at some corners, up or down between the two levels (0: none, one level)
	stairs: 4,
	// how many rooms are drawn ahead
	ahead: 3,
	// pictures on each side wall of a room, at most (fewer when the room is short)
	pictures: 3,
	// a picture's width / height (each image is cropped to fill it)
	ratio: 3 / 4,
	// how tall the pictures are, % of the screen's height (or of 1.2 × its width, if that's less)
	size: 20,
	// the end picture's height, % of the others'
	endSize: 150,
	// px of scrolling that walk you from one room's end to the next
	distance: 2000,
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
		'rooms',
		[
			['width', 'width', 35, 120, 1, '%'],
			['ceiling height', 'height', 200, 600, 1, '%'],
			['length', 'roomLength', 100, 400, 1, '%'],
			['turn', 'turn', 45, 120, 1, '°'],
			['turn varies', 'vary', 0, 40, 1, '°'],
			['turn length', 'turnWidth', 10, 150, 1, '%'],
			['steps', 'stairs', 0, 8, 1],
			['rooms ahead', 'ahead', 1, 5, 1],
		],
	],
	[
		'pictures',
		[
			['per wall', 'pictures', 0, 4, 1],
			['ratio', 'ratio', RATIOS],
			['size', 'size', 15, 60, 1, '%'],
			['end picture', 'endSize', 80, 250, 1, '%'],
		],
	],
	[
		'scroll',
		[
			['scroll per room', 'distance', 100, 2000, 10, 'px'],
			['smooth', 'smooth', 0.05, 1.5, 0.05],
			['wider with speed', 'speedWiden', 0, 60, 1, '%'],
		],
	],
];

// The gallery is white and fades into white: the frame and panel are dark (css/base.css, css/panel.css:
// .is-room), and the page behind is the haze's white (.is-haze), as on 11
document.documentElement.classList.add('is-room', 'is-haze');

// No arrival: the gallery starts at rest, facing the first end picture
runDemo({ settings: SETTINGS, groups: GROUPS, createStage, view: Turns, arrival: false });
