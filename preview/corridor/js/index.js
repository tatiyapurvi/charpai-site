// Variation 01: two walls that bend into circles side by side, like two eyes seen from above (js/circles.js).
// The scroll, the springs and the panel are js/demo.js's.

import { runDemo } from './demo.js';
import { createStage } from './circles.js';
import { RATIOS } from './panel.js';

// The settings the panel changes. Lengths are relative to the screen so the corridor keeps its look at
// any size.
const SETTINGS = {
	// px: the camera's distance from the plane where a picture is drawn at its own size
	perspective: 720,
	// %: where the corridor vanishes (perspective-origin)
	originX: 50,
	originY: 50,
	// the distance between the two walls (at the gap, when they bend), % of the screen's width
	width: 20,
	// degrees each picture is turned towards the middle: 90 lies flat on its wall, 0 faces the camera
	angle: 90,
	// how much the walls bend: seen from above, each wall is the inner edge of a circle, the two circles
	// side by side with a gap halfway down the corridor, like two eyes. 0: straight walls (endless
	// circles); 1: the smallest circles, which the pictures drawn go round exactly once
	bend: 0.16,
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
	// how much more the walls bend at full scroll speed, added to `bend` (0: they don't answer to speed)
	speedBend: 0,
};

// The panel's controls: [label, key, min, max, step, unit], or [label, key, choices]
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
			['bend', 'bend', 0, 1, 0.01],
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
			['bend with speed', 'speedBend', 0, 0.6, 0.01],
		],
	],
];

runDemo({ settings: SETTINGS, groups: GROUPS, createStage });
