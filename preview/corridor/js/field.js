// Variation 03: a field of pictures, portrait and landscape, spread evenly across the screen and far into
// it. Scrolling moves you through the field. Each picture is sharp in a band at mid-distance and blurs on
// both sides of it, like a camera's depth of field: far away, as it comes out of the dark, and close by,
// just before it passes you. The whole field moves a little away from the pointer.
//
// Field works out where every picture is; the stage draws them on the shared scene (js/scene.js), one
// plane each, blurred in its fragment shader (TSL). Variation 04 (js/tunnel.js) draws on the same stage, with
// the whole image streaking at speed (createStage's `streaks`).

import { createScene, THREE, TSL, cropTo, sinc } from './scene.js';
import { hash, mod, smooth } from './utils.js';
import { View } from './view.js';

const { texture, uniform, uv, vec2, vec3, vec4, float, smoothstep, clamp, step, pow, abs, screenCoordinate, screenUV, sin, cos, dot, positionLocal, mix, Fn, If } = TSL;
const fractNode = TSL.fract;

// Where picture n sits across the screen, -1…1 each way. The screen is cut into a grid of cells (wider
// than tall on a landscape screen, taller on a portrait one), and each run of pictures as long as the
// grid has one in every cell, in a shuffled order and anywhere inside its cell: the screen fills evenly,
// with no pattern to it. order(): the cells' shuffled order for a run (04's sectors too, js/tunnel.js).
const orders = new Map();
export const order = (run, cells) => {
	const key = `${run}:${cells}`;
	if (!orders.has(key)) {
		if (orders.size > 500) orders.clear();
		const cellsInOrder = Array.from({ length: cells }, (_, i) => i);
		for (let i = cells - 1; i > 0; i--) {
			const j = Math.floor(hash(run * cells + i, 5) * (i + 1));
			[cellsInOrder[i], cellsInOrder[j]] = [cellsInOrder[j], cellsInOrder[i]];
		}
		orders.set(key, cellsInOrder);
	}
	return orders.get(key);
};
const spot = (n, cols, rows) => {
	const cells = cols * rows;
	const run = Math.floor(n / cells);
	const cell = order(run, cells)[n - run * cells];
	const x = (cell % cols) + 0.5 + (hash(n, 3) - 0.5) * 0.8;
	const y = Math.floor(cell / cols) + 0.5 + (hash(n, 4) - 0.5) * 0.8;
	return [(x / cols) * 2 - 1, (y / rows) * 2 - 1];
};

// The ratios a picture can have, width / height
const PORTRAITS = [4 / 5, 3 / 4, 2 / 3];
const LANDSCAPES = [5 / 4, 4 / 3, 3 / 2];

// The blur's taps: the middle, an inner ring of 6 and an outer ring of 10, turned against each other,
// each weighted less the further out it is
const TAPS = [[0, 0]];
for (let i = 0; i < 6; i++) TAPS.push([0.45, (i / 6) * 2 * Math.PI]);
for (let i = 0; i < 10; i++) TAPS.push([0.9, ((i + 0.5) / 10) * 2 * Math.PI]);
const DISC = TAPS.map(([r, a]) => ({ x: Math.cos(a) * r, y: Math.sin(a) * r, weight: Math.exp(-1.6 * r * r) }));
const WEIGHT = DISC.reduce((sum, tap) => sum + tap.weight, 0);

// 04's streak, over the whole image: the number of reads along it, each from its own moment
const STREAK_READS = 12;

// How strongly a bowed picture is lit by its angle (from in front)
const BOW_LIGHT = 0.6;

// streaks: whether the whole image streaks at speed (04), see streak(); bows: whether the pictures can bow
// like a cloth, across their width and their height (04), see place()'s `curl`
export async function createStage(canvas, images, { streaks = false, bows = false } = {}) {
	const scene = await createScene(canvas, images);
	// a bowing picture bends across its width and its height: 24 × 24
	const plane = bows ? new THREE.PlaneGeometry(1, 1, 24, 24) : new THREE.PlaneGeometry(1, 1);

	// How much of a tap at q lands on the picture: 1 inside, 0 outside, soft over the feather
	const inside = (q, feather) => {
		const edges = smoothstep(feather.negate(), feather, q).mul(smoothstep(feather.negate(), feather, q.oneMinus()));
		return edges.x.mul(edges.y);
	};

	// 04's streak. Moving fast, everything is drawn out into lines through the vanishing point. Drawn over
	// the whole image after the pictures: each pixel reads the image at STREAK_READS points on its line
	// through the vanishing point (`centre`, 0…1 across the screen, down), from 1 / (1 + `amount`) to
	// 1 + `amount` times as far from it, weighed less the further from the pixel (down to nothing at both
	// ends), so each thing stretches both in and out and tapers at both ends: lines, not rectangles. Reads
	// beyond the screen's edges don't count. From a start dithered per pixel, so the reads blend into a
	// fine grain. Its cost is the screen's size, however many pictures overlap.
	const streak = streaks && {
		centre: uniform(new THREE.Vector2(0.5, 0.5)),
		amount: uniform(0),
		// the scene drawn for it, and whether at half the resolution: while the streak is long it's all
		// lines, so the half that isn't drawn isn't missed, and both the scene and the reads cost less
		scenePass: null,
		coarse: false,
	};
	if (streaks) {
		scene.post((scenePass) => {
			streak.scenePass = scenePass;
			const image = scenePass.getTextureNode();
			return Fn(() => {
				const colour = vec3(0).toVar();
				If(streak.amount.lessThan(0.0005), () => {
					colour.assign(image.sample(screenUV).rgb);
				}).Else(() => {
					const dither = fractNode(sin(dot(screenCoordinate, vec2(12.9898, 78.233))).mul(43758.5453));
					const out = screenUV.sub(streak.centre);
					let sum = null;
					let total = float(0);
					for (let i = 0; i < STREAK_READS; i++) {
						// -1…1 along the line: in towards the vanishing point, out away from it
						const t = float(i).add(dither).div(STREAK_READS).mul(2).sub(1);
						const q = streak.centre.add(out.mul(pow(streak.amount.add(1), t)));
						// reads beyond the screen's edges don't count
						const onScreen = step(0, q.x).mul(step(q.x, 1)).mul(step(0, q.y)).mul(step(q.y, 1));
						const weight = abs(t).oneMinus().mul(onScreen);
						const read = image.sample(q).rgb.mul(weight);
						sum = sum ? sum.add(read) : read;
						total = total.add(weight);
					}
					colour.assign(sum.div(total.max(0.0001)));
				});
				// opaque over the page's black
				return vec4(colour, 1);
			})();
		});
	}

	return {
		...scene.stage,

		// The streak for this frame (04): centre { x, y }, 0…1 across the screen from the top left; amount.
		// The scene goes to half the resolution above an amount of 0.6 and back to full below 0.4, a gap so
		// it doesn't switch back and forth.
		streak({ centre, amount }) {
			if (!streak) return;
			streak.centre.value.set(centre.x, centre.y);
			streak.amount.value = amount;
			const coarse = streak.coarse ? amount > 0.4 : amount > 0.6;
			if (coarse !== streak.coarse) {
				streak.coarse = coarse;
				streak.scenePass.setResolutionScale(coarse ? 0.5 : 1);
			}
		},

		// A picture showing image `index`
		picture(index) {
			const map = scene.textures[index];
			const at = {
				// the blur's radius, in the picture's own width and height (so it's round on the screen)
				radius: uniform(new THREE.Vector2()),
				// how many mip levels blurrier each tap reads, so the taps blend into one another
				bias: uniform(0),
				// the part of the image the picture shows (object-fit: cover)
				crop: uniform(new THREE.Vector2(1, 1)),
				// 0 to 1: out of the dark, and gone again just before the camera
				shown: uniform(0),
				// how soft its edges are, in its own size (04, at speed: no rectangles in the streaks)
				soften: uniform(0),
				// 04: how far it bows, across its width (x) and its height (y), radians from one edge to the
				// other (+: its edges back, away from the camera), and its plane's size, px
				curl: uniform(new THREE.Vector2()),
				span: uniform(new THREE.Vector2(1, 1)),
			};
			// the surface's angles at this point, from −curl / 2 at one edge to curl / 2 at the other
			const bent = positionLocal.xy.mul(at.curl);

			const feather = at.radius.mul(0.5).max(0.0005);
			const crop = (q) => clamp(q, 0, 1).sub(0.5).mul(at.crop).add(0.5);

			// A sharp picture (no blur) reads its image once; a blurred one, once per tap of the disc. All in
			// one function, with the point on the picture worked out before the two ways part: a value first
			// used inside one of them would be left unset in the other.
			const drawn = Fn(() => {
				// The plane reaches past the picture by the blur's radius, so the blur can spread over its
				// edges. p: where this point is on the picture, 0…1 inside it. A tap's weight is how much of
				// it lands on the picture, soft over half the radius.
				const p = uv().sub(0.5).mul(at.radius.mul(2).add(1)).add(0.5).toVar();
				const result = vec4(0).toVar();
				If(at.radius.x.add(at.radius.y).lessThan(0.00001), () => {
					result.assign(vec4(texture(map, crop(p)).rgb, inside(p, feather)));
				}).Else(() => {
					let colour = null;
					let cover = float(0);
					for (const tap of DISC) {
						const q = p.add(at.radius.mul(vec2(tap.x, tap.y)));
						const weight = inside(q, feather).mul(tap.weight);
						const sample = texture(map, crop(q)).bias(at.bias).rgb.mul(weight);
						colour = colour ? colour.add(sample) : sample;
						cover = cover.add(weight);
					}
					result.assign(vec4(colour.div(cover.max(0.00001)), cover.div(WEIGHT)));
				});
				// 04 at speed: the softening fades the picture in from its edges, inside it, so the plane
				// keeps its size (and its cost)
				if (streaks) {
					const edges = smoothstep(0, at.soften.max(0.0001), p).mul(smoothstep(0, at.soften.max(0.0001), p.oneMinus()));
					result.assign(vec4(result.rgb, result.a.mul(edges.x.mul(edges.y))));
				}
				// 04: a bowed picture is lit by its angles, so the curve shows
				if (bows) {
					const angle = uv().sub(0.5).mul(at.curl);
					result.assign(vec4(result.rgb.mul(mix(float(1), cos(angle.x).mul(cos(angle.y)), BOW_LIGHT)), result.a));
				}
				return result;
			})();

			const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
			// the colour's alpha is how much of the picture covers this point; `shown` fades it
			material.colorNode = drawn;
			material.opacityNode = at.shown;
			// 04: the picture bowed across its width and its height, like a cloth: each way an arc (in its own
			// space, before it's placed), a point x of the way from its middle x × sinc(a) across and its size ×
			// x × a/2 × sinc²(a/2) back, the two ways' depths added
			if (bows) {
				const back = (q, a, size) => {
					const half = sinc(a.mul(0.5));
					return size.mul(q).mul(a.mul(0.5)).mul(half).mul(half);
				};
				material.positionNode = vec3(
					positionLocal.x.mul(sinc(bent.x)),
					positionLocal.y.mul(sinc(bent.y)),
					back(positionLocal.x, bent.x, at.span.x).add(back(positionLocal.y, bent.y, at.span.y)).negate(),
				);
			}

			// a plain mesh, placed by its position and scale, so three.js can sort the pictures far to near
			return { mesh: scene.add(material, plane, { placed: true }), at, ratio: map.image.width / map.image.height };
		},

		// The camera for this frame: `far` px deep, everything shifted by `shift` px
		aim(perspective, originX, originY, far, shift) {
			scene.aim({ perspective, originX, originY, far: perspective + far + 100, shift });
		},

		// turnX, turnY: radians the picture is turned about its horizontal and vertical axes; soften: how soft
		// its edges are (04); curl: how far it bows, { x, y } (04, see `at.curl`)
		place(pic, { x, y, z, width, height, radius, bias, ratio, shown, turnX = 0, turnY = 0, soften = 0, curl = { x: 0, y: 0 } }) {
			pic.mesh.position.set(x, y, z);
			pic.mesh.rotation.set(turnX, turnY, 0);
			// the picture, plus the blur's radius on every side
			pic.mesh.scale.set(width * (1 + 2 * radius.x), height * (1 + 2 * radius.y), 1);
			pic.at.curl.value.set(curl.x, curl.y);
			pic.at.span.value.set(width * (1 + 2 * radius.x), height * (1 + 2 * radius.y));
			pic.at.radius.value.set(radius.x, radius.y);
			pic.at.bias.value = bias;
			pic.at.soften.value = soften;
			cropTo(pic.at.crop.value, ratio, pic.ratio);
			pic.at.shown.value = shown;
			pic.mesh.visible = true;
		},
	};
}

// The field: picture n is n pictures' spacing deep from where the scroll started, at spot(n) across the
// screen. Scrolling brings every picture closer; one that passes the camera is gone, and the next comes out
// of the dark at the far end, so the field never ends.
export class Field extends View {
	// count: how many images there are; stage: this file's; live: the settings as they're drawn (eased by
	// js/demo.js); size: the elements, a multiple of count, more than the pictures drawn at once
	constructor(count, stage, live, size) {
		super(stage, live);
		// Picture n is drawn by element n mod size, which always shows image n mod count
		this.elements = Array.from({ length: size }, (_, k) => stage.picture(k % count));
		this.resize();
	}

	// This frame's measures, px: the depth between one picture and the next and how far the field goes, the
	// sharp band, a picture's size and how far the pictures spread
	measure() {
		const S = this.live;
		const { vw, vh } = this;
		const perspective = S.perspective;
		// px between one picture and the next, in depth; the far end, px from the camera
		const step = (S.spacing / 100) * vh;
		const depth = Math.min(S.depth, this.elements.length - 1);
		const far = depth * step;
		// The sharp band, px from the camera: `range` of the depth wide, its middle at `focus`
		const focus = (S.focus / 100) * far;
		const sharpFrom = Math.max(focus - ((S.range / 100) * far) / 2, 1);
		const sharpTo = Math.min(focus + ((S.range / 100) * far) / 2, far);
		// Sizes are given as seen on the plane `perspective` px from the camera, where something is drawn
		// at its own size: there, a picture is `size` and the field spans `spread` of the screen. Nearer
		// pictures are bigger, further ones smaller, so the perspective and the spacing change the look.
		const side = (S.size / 100) * Math.min(vw, vh);
		const spanX = (S.spread / 100) * (vw / 2);
		const spanY = (S.spread / 100) * (vh / 2);
		return { perspective, step, depth, far, focus, sharpFrom, sharpTo, side, spanX, spanY };
	}

	// Picture n, `distance` px from the camera: its ratio and size, how blurred it is and how far out of
	// the dark, as place() takes them
	optics(n, distance, { perspective, far, sharpFrom, sharpTo, side }) {
		const S = this.live;
		const ratio = (hash(n, 1) < S.landscapes / 100 ? LANDSCAPES : PORTRAITS)[Math.floor(hash(n, 2) * 3)];
		// the same area whatever the ratio
		const width = side * Math.sqrt(ratio);
		const height = side / Math.sqrt(ratio);
		// Blur: none in the sharp band; towards the far end and towards the camera, up to `blur` of the
		// picture's size. The scroll's speed adds `speedBlur` to every picture at full speed (03).
		const amount = Math.max(smooth(sharpTo, far, distance), 1 - smooth(0, sharpFrom, distance));
		const blur = (amount * S.blur + this.pace * (S.speedBlur ?? 0)) / 100;
		// px on the screen
		const radiusPx = (blur * side * perspective) / distance;
		return {
			width,
			height,
			ratio,
			radius: { x: (blur * side) / width, y: (blur * side) / height },
			// tap spacing on the screen: the mip level that wide
			bias: Math.log2(Math.max(1, radiusPx * 0.45 * 1.5)),
			// Out of the dark over the far fifth; gone again before it reaches the camera
			shown: (1 - smooth(far * 0.8, far, distance)) * smooth(0, sharpFrom * 0.5, distance),
		};
	}

	// progress: how many pictures the field has moved, as a float, unbounded in both directions
	render(progress) {
		// Nothing to draw when the field, the settings and the pointer haven't moved since the last frame
		if (!this.changed(progress)) return;
		const S = this.live;
		const { vw, vh, pointer } = this;
		const m = this.measure();

		// The whole field moves away from the pointer, up to `follow` of the screen at its edges
		this.stage.aim(m.perspective, S.originX, S.originY, m.far, {
			x: -pointer.x * (S.follow / 100) * (vw / 2),
			y: -pointer.y * (S.follow / 100) * (vh / 2),
		});

		const [cols, rows] = vw >= vh ? [4, 3] : [3, 4];
		const first = Math.floor(progress) + 1;
		const last = Math.floor(progress + m.depth);
		for (let n = first; n <= last; n++) {
			// px from the camera
			const distance = (n - progress) * m.step;
			if (distance <= 0) continue;
			const [sx, sy] = spot(n, cols, rows);
			this.place(this.elements[mod(n, this.elements.length)], {
				x: sx * m.spanX,
				y: -sy * m.spanY,
				z: m.perspective - distance,
				...this.optics(n, distance, m),
			});
		}
		this.sweep(this.elements);

		this.stage.render();
	}
}
