// Depth Scroll Effects, variation 02 · Settings: the panel the other variations use (js/panel.js), over
// script.js's CONFIG. spring.config({ lag }) retunes the flight, distortion and make-way springs on the fly,
// keeping where they are and how fast they're going.

import { createPanel } from '../panel.js';
import { CONFIG, flight, distort, ways, redraw, relayoutSoon } from './script.js';

// The panel's values, flat, from CONFIG
const SETTINGS = {
	flightLag: CONFIG.FLIGHT.lag,
	speed: CONFIG.SPEED,
	wave: CONFIG.WAVE,
	swerve: CONFIG.SWERVE,
	split: CONFIG.SPLIT,
	fullSpeed: CONFIG.FULL_SPEED,
	distortLag: CONFIG.DISTORT.lag,
	widen: CONFIG.WIDEN,
	clear: CONFIG.CLEAR,
	reach: CONFIG.REACH,
	turn: CONFIG.TURN,
	wayLag: CONFIG.WAY.lag,
	size: CONFIG.SIZE,
	spacing: CONFIG.SPACING,
	spread: CONFIG.SPREAD,
	far: CONFIG.FAR,
	fade: CONFIG.FADE,
};

// Where each value goes in CONFIG, and what it takes for the demo to show it
const APPLY = {
	flightLag: (v) => ((CONFIG.FLIGHT.lag = v), flight?.config({ lag: v })),
	speed: (v) => (CONFIG.SPEED = v),
	wave: (v) => ((CONFIG.WAVE = v), redraw()),
	swerve: (v) => ((CONFIG.SWERVE = v), redraw()),
	split: (v) => ((CONFIG.SPLIT = v), redraw()),
	fullSpeed: (v) => ((CONFIG.FULL_SPEED = v), redraw()),
	distortLag: (v) => ((CONFIG.DISTORT.lag = v), distort?.config({ lag: v })),
	widen: (v) => ((CONFIG.WIDEN = v), redraw()),
	clear: (v) => ((CONFIG.CLEAR = v), redraw()),
	reach: (v) => ((CONFIG.REACH = v), redraw()),
	turn: (v) => ((CONFIG.TURN = v), redraw()),
	wayLag: (v) => ((CONFIG.WAY.lag = v), ways.forEach((way) => way.config({ lag: v }))),
	size: (v) => ((CONFIG.SIZE = v), relayoutSoon()),
	spacing: (v) => ((CONFIG.SPACING = v), relayoutSoon()),
	spread: (v) => ((CONFIG.SPREAD = v), relayoutSoon()),
	far: (v) => ((CONFIG.FAR = v), relayoutSoon()),
	fade: (v) => ((CONFIG.FADE = v), relayoutSoon()),
};

// The panel's controls: [label, key, min, max, step, unit]
const GROUPS = [
	[
		'flight',
		[
			['smooth', 'flightLag', 0.1, 2, 0.01],
			['speed', 'speed', 0.5, 8, 0.1],
		],
	],
	[
		'distortions',
		[
			['ripple', 'wave', 0, 1, 0.01],
			['swerve', 'swerve', 0, 1, 0.01],
			['rgb split', 'split', 0, 1, 0.01],
			['full at (px/s)', 'fullSpeed', 1000, 20000, 250],
			['smooth', 'distortLag', 0.05, 1, 0.01],
		],
	],
	['warp', [['widen', 'widen', 0, 60, 1, '°']]],
	[
		'make way',
		[
			['clear', 'clear', 0, 2, 0.05],
			['reach', 'reach', 0.3, 4, 0.05],
			['turn', 'turn', -45, 45, 1, '°'],
			['smooth', 'wayLag', 0.05, 1, 0.01],
		],
	],
	[
		'layout',
		[
			['photo size', 'size', 0.2, 0.8, 0.01],
			['photo spacing', 'spacing', 0.2, 1.5, 0.01],
			['spread', 'spread', 0.3, 2, 0.01],
			['distance', 'far', 2, 12, 0.1],
			['fade in', 'fade', 0, 1, 0.01],
		],
	],
];

createPanel(SETTINGS, GROUPS, (key, value) => {
	SETTINGS[key] = value;
	APPLY[key](value);
});
