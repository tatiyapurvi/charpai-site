// Variation 09: an enfilade, walking through a row of gallery rooms hung salon-style (js/enfilade.js). The
// scroll, the springs and the panel are js/demo.js's.

import { runDemo } from './demo.js';
import { createStage, Enfilade } from './enfilade.js';

// The settings the panel changes. Lengths are relative to the screen so the rooms keep their look at any
// size.
const SETTINGS = {
	// px: the camera's distance from the back wall of the room you're in, whose pictures are drawn at their
	// own size
	perspective: 900,
	// %: where the rooms vanish (perspective-origin): your eye, against the room
	originX: 50,
	originY: 50,
	// how far the pointer turns your head, degrees
	look: 30,
	// a room's width, % of the screen's width, and its height, % of the screen's height, at its back wall
	roomWidth: 55,
	roomHeight: 65,
	// how deep a room is, % of the perspective
	depth: 282,
	// the doorway's width, % of the room's width, and its height, % of the room's height
	doorWidth: 30,
	doorHeight: 72,
	// how many pictures fit up a wall's height, roughly: the more, the smaller
	density: 5,
	// between pictures, % of the room's height
	gap: 5,
	// how strongly each room's lamp lights it, %
	light: 100,
	// how bright each room ahead is against the one before it, %
	dim: 87,
	// how many rooms are drawn ahead
	rooms: 5,
	// px of scrolling that walk through one room
	distance: 700,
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
			['look around', 'look', 0, 30, 1, '°'],
		],
	],
	[
		'rooms',
		[
			['width', 'roomWidth', 20, 100, 1, '%'],
			['height', 'roomHeight', 20, 100, 1, '%'],
			['depth', 'depth', 60, 300, 1, '%'],
			['doorway width', 'doorWidth', 15, 80, 1, '%'],
			['doorway height', 'doorHeight', 55, 95, 1, '%'],
			['rooms ahead', 'rooms', 1, 5, 1],
		],
	],
	[
		'hang',
		[
			['density', 'density', 1.5, 6, 0.1],
			['gap', 'gap', 0, 5, 0.1, '%'],
		],
	],
	[
		'light',
		[
			['lamps', 'light', 0, 100, 1, '%'],
			['next room', 'dim', 10, 100, 1, '%'],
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

// The rooms are white, so the frame and the panel are dark (css/base.css, css/panel.css: .is-room, as on 08
// with its room on)
document.documentElement.classList.add('is-room');

// The arrival: a slow walk back into place from 3 rooms ahead, easing in and out (expo)
runDemo({ settings: SETTINGS, groups: GROUPS, createStage, view: Enfilade, arrival: 'expo.inOut', from: 3, arrivalTime: 4.5 });
