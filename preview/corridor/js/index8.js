// Variation 08: going up a museum's spiral ramp (js/spiral.js). The scroll, the springs and the panel are
// js/demo.js's.

import { runDemo } from './demo.js';
import { createStage } from './spiral.js';
import { RATIOS } from './panel.js';

// The settings the panel changes. Lengths are relative to the screen so the corridor keeps its look at
// any size.
const SETTINGS = {
	// px: the camera's distance from the plane where a picture is drawn at its own size
	perspective: 720,
	// %: where the corridor vanishes (perspective-origin)
	originX: 50,
	originY: 63,
	// the distance between the two walls, % of the screen's width
	width: 100,
	// degrees each picture is turned towards the middle: 90 lies flat on its wall, 0 faces the camera
	angle: 90,
	// how much the corridor curves with the pointer at the screen's left or right edge, both walls round the
	// same centre (to the pointer's side; straight with it in the middle): at 0.5 the drawn corridor goes
	// half way round
	steer: 0.5,
	// how far the corridor climbs with the pointer in the middle: the height of its far end above the
	// camera, % of a picture's height (below 0, it goes down)
	climb: 0,
	// how much the pointer raises it at the screen's top edge, and lowers it at the bottom, % of a picture's
	// height
	lift: 180,
	// the gallery itself: white walls behind the pictures, a floor and a ceiling (1 on, 0 off; eased, so
	// it fades in and out)
	room: 0,
	// a picture's width / height
	ratio: 3 / 4,
	// a picture's height, % of the screen's height
	height: 75,
	// between two pictures on a wall, % of a picture's width
	gap: 20,
	// how far the right wall's pictures are shifted along the corridor, in pictures
	offset: 0,
	// how many pictures past the plane stay visible before they have faded into the black
	depth: 16,
	// px of scrolling that move the corridor by one picture
	distance: 260,
	// the lag of the spring the corridor glides on after the scroll: higher catches up more slowly
	smooth: 0.35,
	// ms of lag each picture adds to the one ahead of it (in the direction you scroll), so the
	// trailing pictures catch up a moment later and the gaps stretch and settle; 0 moves them all together.
	trail: 30,
	// how far the vanishing point follows the pointer, % of the screen
	follow: 0,
	// how far the corridor climbs at full scroll speed (and down, scrolling back), % of a picture's height
	// (0: it doesn't answer to speed)
	speedClimb: 0,
};

// The panel's controls: [label, key, min, max, step, unit], [label, key, choices] or [label, key, 'checkbox']
const GROUPS = [
	[
		'corridor',
		[
			['perspective', 'perspective', 200, 2000, 10, 'px'],
			['perspective origin x', 'originX', 0, 100, 1, '%'],
			['perspective origin y', 'originY', 0, 100, 1, '%'],
			['origin follows pointer', 'follow', 0, 40, 1, '%'],
			['width', 'width', 20, 160, 1, '%'],
			['picture angle', 'angle', 0, 90, 1, '°'],
			['bend follows pointer', 'steer', 0, 0.6, 0.01],
			['climb', 'climb', -300, 300, 1, '%'],
			['climb follows pointer', 'lift', 0, 300, 1, '%'],
			['walls, floor and ceiling', 'room', 'checkbox'],
		],
	],
	[
		'pictures',
		[
			['ratio', 'ratio', RATIOS],
			['height', 'height', 20, 90, 1, '%'],
			['gap', 'gap', 0, 100, 1, '%'],
			['right wall offset', 'offset', 0, 1, 0.05],
		],
	],
	[
		'scroll',
		[
			['visible depth', 'depth', 2, 16, 0.5],
			['scroll per picture', 'distance', 100, 1000, 10, 'px'],
			['smooth', 'smooth', 0.05, 1.5, 0.05],
			['delay per picture', 'trail', 0, 200, 1, 'ms'],
			['climb with speed', 'speedClimb', 0, 300, 1, '%'],
		],
	],
];

// The walls, floor and ceiling: the panel's checkbox and the switch under the credit are the same setting.
// Either one changes it, and both show it. With it on, the page around the corridor is white, so the frame
// and the panel turn dark (css/base.css, css/panel.css: .is-room).
const roomToggle = document.querySelector('.frame__room-check');
const onSetting = (key, value) => {
	if (key !== 'room') return;
	document.documentElement.classList.toggle('is-room', value >= 0.5);
	roomToggle.checked = value >= 0.5;
};

// It opens as if the pointer were at the left edge, the corridor bent that way, and straightens as it glides
// into place, the pointer seeming to move to the middle, so it's clear the bend follows the pointer
const demo = runDemo({ settings: SETTINGS, groups: GROUPS, createStage, onSetting, pointerFrom: { x: -1, y: 0 } });
roomToggle.addEventListener('change', () => demo.set('room', roomToggle.checked ? 1 : 0));
