// Variation 05: the grid drains. The pictures make one grid, edge to edge, filling the screen like a wall
// seen head-on; in the middle the wall bends down into a deep well. Scrolling down brings the grid up out of
// it: the pictures rise out of the shade, curve over the rim and spread out to the edges, and new ones keep
// coming up, endlessly; scrolling up pours them back in. The well follows the pointer.
//
// The grid is in rings around the well, each a fixed number of times wider than the one inside it, so a
// picture keeps its shape at any size and the rings can flow in for ever (one ring in per `distance` px of
// scrolling). Drain works out where every ring and picture is; the stage draws them on the shared scene
// (js/scene.js), one plane each, bent onto the well in its vertex shader (TSL).

import { createScene, THREE, TSL, cover, cropTo } from './scene.js';
import { DEG, mod } from './utils.js';
import { View } from './view.js';

const { uniform, uv, vec3, cos, sin, exp, float, mix, clamp, log, pow } = TSL;

// At most this many pictures in a ring, and rings drawn at once
const MAX_SECTORS = 24;
const RING_SLOTS = 26;

export async function createStage(canvas, images) {
	const scene = await createScene(canvas, images);
	// Each picture is bent: 10 × 10 points across it
	const grid = new THREE.PlaneGeometry(1, 1, 10, 10);

	// Shared by every picture's shader, set every frame by shape()
	const shared = {
		// the well's middle, px across the wall
		centre: uniform(new THREE.Vector2()),
		// how deep it goes, px; how wide its throat is, px
		depth: uniform(0),
		throat: uniform(1),
		// how dark it gets at the bottom, 0…1
		darkness: uniform(0.9),
		// how far the whole wall leans back, radians: seen at an angle, the well shows its depth
		tilt: uniform(0),
	};
	// How far down the well a point r px from its middle is, 0…1: 1 at the bottom, falling to almost 0 a few
	// throats out, where the wall is flat
	const sunk = (r) => {
		const t = r.div(shared.throat);
		const a = t.mul(t).add(1);
		return float(1).div(a.mul(a));
	};

	return {
		...scene.stage,

		// A picture showing image `index`: its place is an arc of a ring, from angle `from` to `to` (radians)
		// and radius `inner` to `outer` (px), its top towards the outside
		picture(index) {
			const map = scene.textures[index];
			// crop: the part of the image the picture shows, so it fills its cell (object-fit: cover)
			const at = { from: uniform(0), to: uniform(1), inner: uniform(1), outer: uniform(2), crop: uniform(new THREE.Vector2(1, 1)) };
			// Across the picture: along the arc, its left at the larger angle; up the picture: out from the
			// well, the radius growing by the same factor at every step, as the rings do (uv() in both stages:
			// in the fragment stage the position is the moved one)
			const angle = mix(at.to, at.from, uv().x);
			const radius = at.inner.mul(exp(at.outer.div(at.inner).log().mul(uv().y)));
			const down = sunk(radius);

			// On the wall, then the wall leant back about the screen's middle line (its top away from the camera)
			const y = shared.centre.y.add(radius.mul(sin(angle)));
			const z = down.mul(shared.depth).negate();
			const material = new THREE.MeshBasicNodeMaterial();
			material.positionNode = vec3(
				shared.centre.x.add(radius.mul(cos(angle))),
				y.mul(cos(shared.tilt)).sub(z.mul(sin(shared.tilt))),
				y.mul(sin(shared.tilt)).negate().add(z.mul(cos(shared.tilt))),
			);
			// The shade inside the well: from where the wall starts to dip (3 throats out) down to the bottom
			// you can see (a sixth of a throat), each ring a step darker than the one outside it (evenly in log
			// radius, as the rings are spaced), `darkness` from there in (above 1, dark further out). The
			// colour is in linear light, so the shade is turned into it (power 2.2): 0.5 looks half as bright.
			const rim = shared.throat.mul(3);
			const inside = clamp(log(rim.div(radius)).div(Math.log(18)), 0, 1);
			const shade = clamp(inside.mul(shared.darkness), 0, 1);
			material.colorNode = cover(map, at.crop).rgb.mul(pow(float(1).sub(shade), 2.2));
			return { mesh: scene.add(material, grid), at, ratio: map.image.width / map.image.height };
		},

		// The well for this frame, and the camera looking at the wall from `perspective` px, seeing `depth`
		// px down into it
		shape({ perspective, centre, depth, throat, darkness, tilt }) {
			shared.centre.value.set(centre.x, centre.y);
			shared.depth.value = depth;
			shared.throat.value = throat;
			shared.darkness.value = darkness;
			shared.tilt.value = tilt;
			scene.aim({ perspective, far: perspective + depth + 500 });
		},

		// ratio: the cell's width / height, which the image is cropped to
		place(pic, { from, to, inner, outer, ratio }) {
			cropTo(pic.at.crop.value, ratio, pic.ratio);
			pic.at.from.value = from;
			pic.at.to.value = to;
			pic.at.inner.value = inner;
			pic.at.outer.value = outer;
			pic.mesh.visible = true;
		},
	};
}

// The rings: ring k (an integer, unbounded both ways) has its inner edge at R × e^((k − progress) × L), R
// the screen's half diagonal and L the step between rings (in log radius). Progress runs against the
// scroll, so scrolling down grows every ring out of the well and a new ring comes up in the middle.
export class Drain extends View {
	// count: how many images there are; stage: this file's; live: the settings as they're drawn (eased by
	// js/demo.js)
	constructor(count, stage, live) {
		super(stage, live);
		// Ring k is drawn by slot k mod RING_SLOTS; slot s, picture j shows image (s × MAX_SECTORS + j) mod count
		this.slots = Array.from({ length: RING_SLOTS }, (_, s) =>
			Array.from({ length: MAX_SECTORS }, (_, j) => stage.picture((s * MAX_SECTORS + j) % count)),
		);
		this.pictures = this.slots.flat();
		this.resize();
	}

	// scrolled: how far the scroll has moved, in rings, as a float, unbounded in both directions. Scrolling
	// down brings the rings up out of the well, so their own progress runs the other way: out.
	render(scrolled) {
		const progress = -scrolled;
		// Nothing to draw when the scroll, the settings and the pointer haven't moved since the last frame
		if (!this.changed(progress)) return;
		const S = this.live;
		const { vw, vh, pointer } = this;

		// Pictures per ring (eased, so drawn as the nearest whole number); each one's angle; the step from
		// one ring to the next in log radius, so a picture has the chosen ratio (its width along the arc,
		// over its height out from the well)
		const sectors = Math.max(8, Math.min(MAX_SECTORS, Math.round(S.sectors)));
		const cell = (2 * Math.PI) / sectors;
		const step = cell / S.ratio;
		const gap = S.gap / 100;
		const twist = S.twist * DEG;

		// The well's middle follows the pointer (y up in the scene); the faster the scroll, the deeper the
		// well (`speedDepth` deeper at full speed)
		const centre = { x: pointer.x * (S.follow / 100) * (vw / 2), y: -pointer.y * (S.follow / 100) * (vh / 2) };
		const tilt = S.tilt * DEG;
		this.stage.shape({
			perspective: S.perspective,
			centre,
			depth: (S.depth / 100) * S.perspective * (1 + (S.speedDepth / 100) * this.pace),
			throat: (S.throat / 100) * Math.min(vw, vh),
			darkness: S.darkness / 100,
			tilt,
		});

		// The rings in view: from the smallest worth drawing (4 px) to the one past the farthest corner. The
		// wall leans back, so the screen's top corners show it further out than they are from the middle: each
		// corner is followed along the line of sight onto the wall (flat out there), at most 4 times as far
		// as it is on the screen (near the wall's horizon, at a steep tilt)
		const R = Math.hypot(vw, vh) / 2;
		const reach = (sx, sy) => {
			const onScreen = Math.hypot(sx - centre.x, sy - centre.y);
			const facing = S.perspective * Math.cos(tilt) - sy * Math.sin(tilt);
			if (facing <= 0) return onScreen * 4;
			const y = (sy * S.perspective) / facing;
			const x = (sx * (S.perspective + y * Math.sin(tilt))) / S.perspective;
			return Math.min(Math.hypot(x - centre.x, y - centre.y), onScreen * 4);
		};
		const farthest = Math.max(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => reach((x * vw) / 2, (y * vh) / 2)));
		// (With many thin rings, a wide ratio, more than there are slots: the tiny innermost ones go, deep in
		// the shade.)
		const last = Math.ceil(progress + Math.log((farthest * 1.05) / R) / step);
		const first = Math.max(Math.floor(progress + Math.log(4 / R) / step), last - RING_SLOTS + 1);

		for (let k = first; k <= last; k++) {
			const slot = this.slots[mod(k, RING_SLOTS)];
			const inner = R * Math.exp((k - progress) * step);
			// The rings turn as they pour in, a little more each ring further in: a spiral; every other ring
			// is set half a picture round, like bricks
			const turn = twist * (k - progress) + (mod(k, 2) * cell) / 2;
			for (let j = 0; j < sectors; j++) {
				const start = turn + j * cell;
				this.place(slot[j], {
					from: start + (cell * gap) / 2,
					to: start + cell - (cell * gap) / 2,
					inner: inner * Math.exp((step * gap) / 2),
					outer: inner * Math.exp(step - (step * gap) / 2),
					ratio: S.ratio,
				});
			}
		}
		this.sweep(this.pictures);

		this.stage.render();
	}
}
