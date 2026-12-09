// Depth Scroll Effects, variation 02: a fly-through gallery
//
// A gallery you fly through. Forty photographs hang in the dark at
// different depths, spread around the middle of the screen. The wheel (or
// a swipe on a touch screen) flies a camera forward and back between them, and
// the flight never ends: a photograph left behind comes round again far
// ahead, out of the dark. The photographs in the camera's way move aside as
// it comes, turning a little towards it, and drift back once it has
// passed. As the flight picks up speed, the photographs ripple, those
// moving aside bow, and their colours split; they settle flat when it
// stops. The Settings panel can also widen the view as the flight speeds up
// (the warp, off by default).
//
// The photographs are three.js planes (WebGPU, falling back to WebGL 2 by
// itself; add ?webgl to the URL to force it). Every move is a spring
// (../spring.js), its values copied onto the three.js objects after each
// step, and every gesture comes through one Observer.
//
// How it moves
//   Observer.create({ type: "wheel,touch" })    the wheel and a swipe, in one place
//   createSpring(flown)                         the flight: every turn of the wheel is a new goal, and it keeps its speed
//   spring.getVelocity("z")                     the flight's own speed: for the distortions, the warp, and for photographs to see it coming
//   createSpring(uniform)                       the distortions: a spring on a shader uniform, the flight's speed as the shaders see it
//   createSpring(lens)                          the warp (WIDEN, off by default): a new goal every frame, from the flight's speed
//   createSpring(place), one per photograph     a new { x, y, z, rotationX, rotationY } every frame: making way
//   spring.getVelocity("x") on each of those    the swerve: a photograph bows as its spring moves it aside
//   spring.jump()                               a photograph coming round the loop, a resize, the arrival: straight there, at rest
//   flight.to({ z }, { lag })                   the arrival: a lag for that move only
//   spring.isActive()                           draw only while something moves
//   spring.onRest()                             lift the loader once its bar has arrived

import { createSpring } from '../spring.js';
import { DEG, mod, reducedMotion, shuffle, smooth } from '../utils.js';

gsap.registerPlugin(Observer);

// All the knobs in one place. The Settings panel (settings.js) changes them live.
// Lengths in the scene are in px: at one "screen depth" from the camera
// (where the base field of view makes a scene px a screen px), a
// photograph shows at its size.
// No spring here rebounds: each one glides into its goal (../spring.js).
const CONFIG = {
	// The flight: a spring on the camera's position.
	FLIGHT: { lag: 0.6 },
	SPEED: 5, // how far the camera flies per px of wheel or swipe
	THROW: 0.2, // a swipe flies on after the finger lifts, for this many seconds of its speed

	// The distortions: a spring on the flight's speed as the photographs'
	// shaders see it. Each strength at 0 turns that one off.
	DISTORT: { lag: 0.25 },
	FULL_SPEED: 14250, // the flight speed at which the distortions (and the warp) are at their fullest, in px per second
	WAVE: 0.54, // a ripple running across them
	SWERVE: 0.48, // moving aside, a photograph bows, its edges trailing
	SPLIT: 0.57, // their colours split, along the line out from the middle of the screen

	// The warp: a spring on the camera's field of view.
	WARP: { lag: 0.14 },
	WIDEN: 0, // degrees the view widens at full speed, up to 60 (0: no warp)

	// Make way: a spring on each photograph.
	WAY: { lag: 0.13 },
	CLEAR: 2, // how far photographs keep from the camera's path, in photograph sizes
	REACH: 3.05, // how far ahead of the camera a photograph starts to move, in screen depths
	TURN: -45, // degrees a photograph turns towards the camera's path as it moves aside (below 0: away from it)

	// Layout
	SIZE: 0.2, // a photograph's size, as a share of the screen's shorter side
	SPACING: 0.2, // the depth between photographs, in screen depths
	SPREAD: 1, // how far they spread across: 1 fills the screen at one screen depth
	FAR: 12, // how far ahead photographs show, in screen depths (at most the loop's depth, less a photograph)
	FADE: 0.33, // the share of that depth, at the far end, where they come out of the dark
	SEED: 15, // which layout
};

const FOV = 50; // the camera's field of view at rest, in degrees
const CROP = 1.25; // the widest a photograph shows, 5:4: a wider picture is cropped to it (a portrait shows whole)
const RIPPLE = 0.004; // how fast the ripple runs: radians per px flown

const loader = document.querySelector('.loader');
const canvas = document.querySelector('.stage');

const { clamp } = gsap.utils;

// A small seeded random number generator (mulberry32), so a layout comes
// out the same on every visit and every resize.
const seeded = (seed) => () => {
	seed = (seed + 0x6d2b79f5) | 0;
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// The photographs, read from the list.
const photos = [...document.querySelectorAll('.photo')].map((img) => {
	const aspect = img.getAttribute('width') / img.getAttribute('height');
	return {
		img,
		aspect, // the picture's
		frame: Math.min(aspect, CROP), // the plane's
	};
});

// Layout -------------------------------------------------------------------
//
// One loop of the flight: the photographs one after another in depth,
// SPACING screen depths apart, in a shuffled order. Each is a golden angle
// round from the one before it, so neighbours in depth never bunch up on
// one side. Every third (the third, the sixth, …) sits right in the
// camera's path, the ones that make way, so the flight opens on two spread
// ones and the first to make way is still far enough ahead to stay on
// screen. The others are spread evenly over the area, out to SPREAD. The
// loop repeats for ever: the camera's position is wrapped into it every
// frame.

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const view = { w: innerWidth, h: innerHeight, depth: 1 }; // depth: one screen depth, in px
let loop = 1; // the loop's depth
let behind = 0; // how far behind the camera a photograph goes before it comes round again
let far = 1; // how far ahead photographs show

const layout = () => {
	view.w = innerWidth;
	view.h = innerHeight;
	view.depth = view.h / 2 / Math.tan((FOV / 2) * DEG);
	const gap = CONFIG.SPACING * view.depth;
	loop = photos.length * gap;
	behind = gap / 2;
	// Short of the loop's far end, so a photograph comes round there unseen.
	far = Math.min(CONFIG.FAR * view.depth, loop - behind - gap);
	const size = CONFIG.SIZE * Math.min(view.w, view.h);
	const random = seeded(CONFIG.SEED);
	shuffle([...photos], random).forEach((p, k) => {
		p.angle = k * GOLDEN + (random() - 0.5) * 0.6;
		if (k % 3 !== 2) {
			const r = Math.sqrt(random()) * CONFIG.SPREAD; // over an ellipse the shape of the screen
			p.x = Math.cos(p.angle) * r * (view.w / 2);
			p.y = Math.sin(p.angle) * r * (view.h / 2);
		} else {
			const r = random() * 0.5 * size; // less than half a photograph from the path
			p.x = Math.cos(p.angle) * r;
			p.y = Math.sin(p.angle) * r;
		}
		p.depth = (k + 1 + (random() - 0.5) * 0.5) * gap; // from where the flight starts
		p.size = size;
		p.w = size * Math.sqrt(p.frame);
		p.h = size / Math.sqrt(p.frame);
		p.ahead = null; // how far ahead of the camera it is (set every frame)
	});
};

// The stage (three.js) -----------------------------------------------------
//
// Set up in initStage() below, behind the loader. Until then (and for good,
// if there's no WebGPU or WebGL 2), the photographs are a plain grid, and
// the gestures below do nothing.

let stage = null; // the three.js setup
let camera = null;
let flight = null; // spring: the camera's z
let warp = null; // spring: the camera's field of view
let distort = null; // spring: the distortions' speed uniform
const ways = []; // springs: each photograph's x, y, z, rotationX, rotationY

const initStage = async () => {
	// Loaded only when it's going to be used.
	const THREE = await import('../three.webgpu.min.js');
	const {
		texture,
		uniform,
		uv,
		screenUV,
		positionLocal,
		positionView,
		modelScale,
		vec2,
		vec3,
		abs,
		min,
		max,
		sin,
		sqrt,
		dot,
		length,
		smoothstep,
		dFdx,
		dFdy,
		screenSize,
	} = THREE.TSL;

	const renderer = new THREE.WebGPURenderer({
		canvas,
		antialias: true,
		alpha: true,
		forceWebGL: new URLSearchParams(location.search).has('webgl'),
	});
	renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
	renderer.setClearColor(0x000000, 0); // the page's colour shows through
	await renderer.init();

	// Far off, a photograph is see-through; it comes out of the dark (the
	// page's background, darkest in the middle) over the last FADE of the
	// way, by its distance from the camera.
	const fade = { from: uniform(0), to: uniform(1) };
	const shown = smoothstep(fade.from, fade.to, positionView.z.negate()).oneMinus();

	// The distortions' inputs, shared by every photograph's shader. speed is
	// the flight's speed (1 at FULL_SPEED, flying forward), moved by the
	// distort spring; travel is how far it has flown (the ripple runs with
	// it); the strengths follow CONFIG (update()); ratio is the canvas's
	// pixels per CSS px.
	const fx = {
		speed: uniform(0),
		travel: uniform(0),
		wave: uniform(0),
		swerve: uniform(0),
		split: uniform(0),
		ratio: uniform(1),
	};
	const pace = min(abs(fx.speed), 1); // how fast, either way

	// Vertex: where each point of a photograph goes. Positions are in the
	// plane's own units (-0.5 to 0.5, before its scale), except z, in px
	// (its z scale stays 1). p.swerve is the photograph's own input: how
	// fast its make-way spring is moving it (update()).
	const distortion = (p, i) => {
		const size = modelScale.xy; // its width and height, in px
		const at = positionLocal.xy.mul(size); // the point from its middle, in px
		const radius = length(size).mul(0.5); // from its middle to a corner

		// A ripple running across it with the flight, each photograph a little
		// out of step.
		const ripple = sin(
			at.x
				.div(radius)
				.mul(4.7)
				.sub(fx.travel.mul(RIPPLE))
				.add(i * 1.9),
		)
			.mul(fx.wave)
			.mul(pace)
			.mul(radius)
			.mul(0.12);

		// Swerve: moving aside, its middle leads and its edges trail.
		const side = dot(
			at,
			vec2(p.swerve.y.negate(), p.swerve.x).div(max(length(p.swerve), 0.0001)),
		).div(radius);
		const bow = p.swerve.mul(side.mul(side)).mul(fx.swerve).mul(radius).mul(-0.25);

		return vec3(positionLocal.xy.add(bow.div(size)), positionLocal.z.add(ripple));
	};

	// Fragment: the picture cropped to its plane (landscapes to 5:4, like
	// object-fit: cover), its colours split with the flight's speed, red one
	// way and blue the other, along the line out from the middle of the
	// screen: up to 30 px at full SPLIT and full speed towards the edges,
	// half that in the middle, on every photograph, near or far. (dFdx and
	// dFdy turn screen pixels into the picture's own coordinates.) It shows
	// early: half the speed gives seven tenths of the split.
	const picture = (map, p) => {
		const st = uv()
			.sub(0.5)
			.mul(vec2(p.frame / p.aspect, 1))
			.add(0.5);
		const out = screenUV.sub(0.5);
		const across = out.mul(screenSize);
		const px = across
			.div(max(length(across), 1))
			.mul(length(out).add(0.5))
			.mul(fx.split.mul(sqrt(pace)).mul(fx.ratio).mul(30));
		const shift = dFdx(st).mul(px.x).add(dFdy(st).mul(px.y));
		return vec3(texture(map, st.add(shift)).r, texture(map, st).g, texture(map, st.sub(shift)).b);
	};

	const scene = new THREE.Scene();
	const geometry = new THREE.PlaneGeometry(1, 1, 24, 24); // rows and columns of points to bend
	camera = new THREE.PerspectiveCamera(FOV, view.w / view.h, 1, 100000);

	// One plane per photograph. Its texture comes from an image of its own:
	// a page <img> reports its size on the page, and three.js would upload
	// only that much of it.
	await Promise.all(
		photos.map(async (p, i) => {
			const img = new Image();
			img.src = p.img.currentSrc || p.img.src;
			await img.decode();
			const map = new THREE.Texture(img);
			map.colorSpace = THREE.SRGBColorSpace;
			map.anisotropy = 8;
			map.needsUpdate = true;
			p.swerve = uniform(new THREE.Vector2());
			const material = new THREE.MeshBasicNodeMaterial({ transparent: true });
			material.positionNode = distortion(p, i);
			material.colorNode = picture(map, p);
			material.opacityNode = shown;
			p.mesh = new THREE.Mesh(geometry, material);
			p.mesh.frustumCulled = false; // the distortions can reach past its plane
			scene.add(p.mesh);
			renderer.initTexture(map);
		}),
	);

	stage = {
		renderer,
		scene,
		fade,
		fx,
	};

	// The flight: a spring on the camera's z, copied onto the camera after
	// every step. Every turn of the wheel gives it a new goal (fly() below),
	// and it keeps its velocity through each one, so the notches of a mouse
	// wheel, or a trackpad's stream of small moves, run together into one
	// glide. A new tween per wheel event would start its ease over each time:
	// the camera would surge forward with every notch.
	const flown = { z: 0 };
	flight = createSpring(flown, {
		...CONFIG.FLIGHT,
		restDelta: 0.01,
		onUpdate: () => (camera.position.z = flown.z),
	});

	// The warp: a spring on the camera's field of view, which updates the
	// projection after every step. update() below gives it a new goal every
	// frame, from the flight's speed.
	const lens = { fov: FOV };
	warp = createSpring(lens, {
		...CONFIG.WARP,
		onUpdate: () => {
			camera.fov = lens.fov;
			camera.updateProjectionMatrix();
		},
	});

	// The distortions' strength: a spring on a shader uniform. A TSL uniform
	// keeps its number in .value, so the spring moves that like any object's
	// property, and the shaders read it as they draw. update() gives it the
	// flight's speed as a new goal every frame; it keeps its speed through
	// each one, so the photographs bend into a flight smoothly and ease back
	// to flat when it stops.
	distort = createSpring(fx.speed, { ...CONFIG.DISTORT, restDelta: 0.0005 });

	// One spring per photograph, on its place, copied onto its mesh after
	// every step (rotations in degrees). update() gives each a new goal
	// every frame: its place in the loop (which only changes as it comes
	// round), moved aside if it's in the camera's way.
	photos.forEach((p) => {
		p.place = { x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0 };
		ways.push(
			createSpring(p.place, {
				...CONFIG.WAY,
				restDelta: 0.01,
				onUpdate: (place) => {
					p.mesh.position.set(place.x, place.y, place.z);
					p.mesh.rotation.set(place.rotationX * DEG, place.rotationY * DEG, 0);
				},
			}),
		);
	});

	await renderer.compileAsync(scene, camera);
	fit();
	document.documentElement.classList.add('is-webgl');
	gsap.ticker.add(tick);
};

// Flying -------------------------------------------------------------------

let goal = 0; // where the flight is heading: the camera's z (forward is -z)

const fly = (distance) => {
	if (!flight) return;
	goal -= distance;
	flight.to({ z: goal });
};

// One Observer on the stage hears the page's scrolling gestures: the wheel
// and, on a touch screen, a swipe. Nothing else flies: a mouse drag or a
// pinch does nothing. (The frame lets the pointer through; the panel sits
// outside it, so it scrolls as usual.)
let swiped = false;

Observer.create({
	target: canvas,
	type: 'wheel,touch',
	preventDefault: true, // the stage handles a swipe itself, and a trackpad pinch (ctrl-wheel) doesn't zoom the page
	// A touch wobbles a pixel or two: within 10 px it's no swipe.
	dragMinimum: 10,

	onPress: () => (swiped = false),

	// The wheel flies forward when it scrolls down; a swipe flies forward when
	// it moves up, like a page under a finger. A trackpad pinch arrives as
	// ctrl-wheel: it doesn't fly.
	onChangeY(self) {
		const e = self.event;
		if (e.ctrlKey) return;
		if (e.type === 'wheel') fly(self.deltaY * CONFIG.SPEED);
		else {
			swiped = true;
			fly(-self.deltaY * CONFIG.SPEED);
		}
	},

	// Lift the finger mid-swipe and the flight carries on with its speed, as a
	// page does: the spring is already moving that fast, and just gets a goal
	// further on.
	onRelease(self) {
		if (swiped) fly(-self.velocityY * CONFIG.THROW * CONFIG.SPEED);
	},
});

// Over the frame and the panel, outside Observer's target, a trackpad pinch
// doesn't zoom the whole page either.
addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), { passive: false });

// The keyboard: arrows and Page Up/Down fly a photograph (or four) at a
// time.
addEventListener('keydown', (e) => {
	if (loader.isConnected || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('.panel'))
		return;
	const steps = { ArrowDown: 1, ArrowUp: -1, PageDown: 4, PageUp: -4 }[e.key] ?? 0;
	if (!steps) return;
	e.preventDefault();
	fly(steps * CONFIG.SPACING * view.depth);
});

// Every frame ----------------------------------------------------------------

// Where a photograph goes at its place in the loop (z: home), a distance
// `ahead` of the camera. One that sits within CLEAR of the camera's path
// (the middle of the screen) moves out to CLEAR, straight away from it,
// turning towards it as it goes: not at all REACH screen depths ahead, all
// the way by a quarter of that, well before the camera passes.
const aside = (p, ahead, home) => {
	const r = Math.hypot(p.x, p.y);
	const clear = CONFIG.CLEAR * p.size;
	const reach = CONFIG.REACH * view.depth;
	const push = Math.max(0, clear - r) * (1 - smooth(reach / 4, reach, ahead));
	const ux = r > 1 ? p.x / r : Math.cos(p.angle);
	const uy = r > 1 ? p.y / r : Math.sin(p.angle);
	const turn = clear ? (push / clear) * CONFIG.TURN : 0;
	return {
		x: p.x + ux * push,
		y: p.y + uy * push,
		z: home,
		rotationX: uy * turn,
		rotationY: -ux * turn,
	};
};

const changed = (a, b) =>
	!a ||
	['x', 'y', 'z'].some((k) => Math.abs(a[k] - b[k]) > 0.1) ||
	['rotationX', 'rotationY'].some((k) => Math.abs(a[k] - b[k]) > 0.01);

let widened = null; // the warp's last goal
let distorted = null; // the distortions' last goal

// Wrap each photograph into the loop around the camera, and give the warp
// and the photographs their goals. jump: every photograph straight to its
// goal (after a resize).
const update = (jump = false) => {
	const z = camera.position.z;
	// The flight's own speed, from its spring: nothing to track between
	// frames. (Forward is -z.)
	const velocity = flight.getVelocity('z');

	// The distortions: the flight's speed, forward, 1 at FULL_SPEED.
	const speed = reducedMotion.matches ? 0 : clamp(-1.5, 1.5, -velocity / CONFIG.FULL_SPEED);
	if (distorted === null || Math.abs(speed - distorted) > 0.002 || (!speed && distorted)) {
		distorted = speed;
		distort.to({ value: speed });
	}
	const { fx } = stage;
	fx.travel.value = mod(-z, (2 * Math.PI) / RIPPLE); // one ripple's worth of flight, round and round
	fx.wave.value = CONFIG.WAVE;
	fx.swerve.value = CONFIG.SWERVE;
	fx.split.value = CONFIG.SPLIT;

	// The warp: the faster the flight, the wider the view.
	const fov =
		FOV +
		(reducedMotion.matches
			? 0
			: CONFIG.WIDEN * Math.min(1, Math.abs(velocity) / CONFIG.FULL_SPEED));
	if (widened === null || Math.abs(fov - widened) > 0.01 || (fov === FOV && widened !== FOV)) {
		widened = fov;
		warp.to({ fov });
	}

	// Flying forward, the photographs ahead start to move as early as the
	// camera's speed asks: as far ahead as it flies in two lags of their
	// springs, so they're out of its way in time.
	const lead = Math.max(0, -velocity) * CONFIG.WAY.lag * 2;
	photos.forEach((p, i) => {
		const ahead = mod(p.depth + z + behind, loop) - behind; // its place in the loop
		// Its place gone round the loop since the last frame: behind the
		// camera, or past the far end.
		const round = p.ahead === null || Math.abs(ahead - p.ahead) > loop / 2;
		p.ahead = ahead;
		// How far ahead it actually is, its spring on the way to its place.
		p.seen = z - p.mesh.position.z;
		p.mesh.visible = p.seen > -behind / 2 && p.seen < far;
		// Its shader's own input: how fast its make-way spring is moving it,
		// read from the spring (two photograph sizes a second bows it fully;
		// with reduced motion, not at all).
		const full = reducedMotion.matches ? Infinity : p.size * 2;
		const vx = ways[i].getVelocity('x') / full;
		const vy = ways[i].getVelocity('y') / full;
		const v = Math.max(1, Math.hypot(vx, vy));
		p.swerve.value.set(vx / v, vy / v);
		const to = aside(p, ahead - lead, z - ahead);
		// A new goal every frame it changes: each spring carries its speed
		// through, where a tween restarted every frame would start its ease
		// over each time. Gone round the loop out of sight, it takes its new
		// place at once.
		if (jump || (round && !(p.seen > 0 && p.seen < far))) ways[i].jump(to);
		else if (changed(p.goal, to)) ways[i].to(to);
		else return;
		p.goal = to;
	});
};

// Draw only while something moves: the flight, the warp, the distortions or
// a photograph.
// One more pass after the last move settles the goals that follow from it
// (the warp narrowing back once the flight stops, say).
let dirty = true;

const tick = () => {
	const moving =
		flight.isActive() || warp.isActive() || distort.isActive() || ways.some((s) => s.isActive());
	if (!moving && !dirty) return;
	dirty = moving;
	update();
	stage.renderer.render(stage.scene, camera);
};

// Size ---------------------------------------------------------------------
//
// The layout follows the screen. The camera keeps its place in the loop,
// in proportion, and everything takes its new place at once.

const fit = () => {
	const before = view.depth;
	layout();
	const { renderer, fade, fx } = stage;
	renderer.setSize(view.w, view.h, false);
	camera.aspect = view.w / view.h;
	camera.far = far * 1.5;
	camera.updateProjectionMatrix();
	fade.from.value = far * (1 - CONFIG.FADE);
	fade.to.value = far;
	photos.forEach((p) => p.mesh.scale.set(p.w, p.h, 1));
	fx.ratio.value = renderer.getPixelRatio();
	flight.jump({ z: camera.position.z * (view.depth / before) });
	goal = camera.position.z;
	update(true);
	stage.renderer.render(stage.scene, camera);
	dirty = true;
};

// The layout again, once the stage is up: a moment after a resize, or after a layout setting changed in
// the panel (relayoutSoon, below)
function relayout() {
	if (stage) fit();
}

const resizeSoon = gsap.delayedCall(0.2, relayout).pause();
addEventListener('resize', () => resizeSoon.restart(true));

// Loading ------------------------------------------------------------------
//
// The page waits behind a cover until the font is in, every photograph is
// on the GPU and the shaders are compiled, so nothing stutters at the
// start.

const fill = document.querySelector('.loader__fill');
const filled = { scaleX: 0 };
const bar = createSpring(filled, { lag: 0.2, onUpdate: () => gsap.set(fill, { scaleX: filled.scaleX }) });
const jobs = [
	document.fonts.load('400 1em "Host Grotesk"'),
	...photos.map((p) => p.img.decode()),
	initStage().catch((error) => {
		console.warn('WebGPU and WebGL 2 are both unavailable: showing the plain photographs.', error);
		document.documentElement.classList.add('no-webgl');
	}),
];
let done = 0;
// Jobs finish in bursts. The bar's spring just gets a new goal each time,
// so it fills in one smooth run instead of in jumps. A failed job still
// counts as done: a missing picture shouldn't keep the page covered.
const settle = (job) =>
	Promise.resolve(job)
		.catch(() => {})
		.then(() => bar.to({ scaleX: ++done / jobs.length }));

// The arrival: as the cover lifts, the camera starts ARRIVAL photographs back and the flight carries it
// to its place. jump() puts it there at rest; the lag given with the goal applies to that move only, a
// long glide, and the flight keeps its own lag for every move after it.
const ARRIVAL = 5;
const arrive = () => {
	if (!flight || reducedMotion.matches) return;
	flight.jump({ z: goal + ARRIVAL * CONFIG.SPACING * view.depth });
	flight.to({ z: goal }, { lag: 1 });
};

Promise.all(jobs.map(settle)).then(() => {
	const lift = () => {
		arrive();
		gsap.to(loader, {
			autoAlpha: 0,
			duration: 0.5,
			ease: 'power2.inOut',
			onComplete: () => loader.remove(),
		});
	};
	// Once the bar's spring has arrived, here with the bar full.
	bar.onRest(lift);
});

// For the panel (settings.js): one more frame drawn, with the new values; the layout rebuilt a moment
// after the last change, as on a resize
const redraw = () => (dirty = true);
const relayoutSoon = () => resizeSoon.restart(true);

export { CONFIG, flight, distort, ways, redraw, relayoutSoon };
