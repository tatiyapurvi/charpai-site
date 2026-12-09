// Variation 08's shape: going up a museum's spiral ramp. Like variation 01, two rows of pictures, one on
// each wall, but both walls bend the same way, round one centre, so the corridor curves away to the left
// or to the right, as the pointer moves to that side; and it climbs, or goes down, with the pointer. The
// pictures rise with the ramp, their top and bottom edges running with the floor and ceiling. The camera
// turns into the bend, so both rows stay in view at any bend. The `room` setting adds the gallery itself:
// white walls behind the pictures, a floor and a ceiling.

import { createScene, THREE, TSL, GALLERY, cover, cropNode } from './scene.js';
import { DEG, smooth } from './utils.js';

const { uniform, uv, positionLocal, vec3, cos, sin, abs, mix, smoothstep: fade } = TSL;

// The room's space above and below the pictures, as a share of a picture's height, each
const MARGIN = 0.35;
// How far the walls sit behind the pictures, px, so a picture is always drawn in front of its wall
const BEHIND = 2;

export async function createStage(canvas, images) {
	const scene = await createScene(canvas, images);

	// Shared by every shader, set every frame by shape()
	const shared = {
		width: uniform(1), // a picture's size, px
		height: uniform(1),
		wall: uniform(0), // each wall's distance from the path the camera walks, px
		curve: uniform(1e-9), // 1 / the path's radius, per px, + turning left, − right (never 0: see shape())
		lead: uniform(600), // from the camera to the plane where a picture is drawn at its own size
		rise: uniform(0), // how far the ramp climbs per px along the path
		step: uniform(1), // from one picture to the next, px
		far: uniform(1), // how many pictures past the plane the fade ends
		room: uniform(0), // the room: 0 none, 1 there (eased in between, so it fades in and out)
	};
	// this frame's layout, for place()
	const layout = { step: 1, far: 1 };

	// The point `angle` round the centre and `out` px from the path (+ to the right): towards the centre
	// by (1 − cos angle) × radius (written 2 sin² so it holds for tiny angles), out along the angle, and
	// down the corridor by sin angle × radius
	const onPath = (angle, out) => {
		const half = sin(angle.mul(0.5));
		return {
			x: half.mul(half).mul(-2).div(shared.curve).add(out.mul(cos(angle))),
			z: shared.lead.sub(sin(angle).div(shared.curve)).sub(out.mul(sin(angle))),
		};
	};
	// The ramp's height `along` px along the path from the camera: level with the camera at the plane
	const climb = (along) => along.sub(shared.lead).mul(shared.rise);
	// The fade into the black, `along` px along the path from the camera: over the last 65% of the drawn
	// depth, as for the pictures
	const lit = (along) => fade(shared.far.mul(0.35), shared.far, along.sub(shared.lead).div(shared.step)).oneMinus();

	// The room ---------------------------------------------------------------
	//
	// Two walls, a floor and a ceiling, each one long strip from beside the camera to the end of the
	// fade: x along the path, y across (up the wall, or from wall to wall). They follow the same curve
	// and climb as the pictures, the walls just behind them, the floor and ceiling MARGIN of a picture's
	// height below and above. White tones, a little darker where the surfaces meet, and into the black
	// with the distance.
	const strip = new THREE.PlaneGeometry(1, 1, 256, 1);
	const room = [];
	// How far along the path a point of a strip is (0 to 1 down its length): from just behind the camera to
	// past the far end of the fade
	const span = (t) => mix(shared.lead.negate().mul(0.2), shared.lead.add(shared.far.add(1).mul(shared.step)), t);
	const surface = (kind, side) => {
		// its white, and how dark it gets where it meets the next surface
		const [tone, edge] = GALLERY[kind];
		// In the vertex shader, from the plane's own -0.5 to 0.5
		const along = span(positionLocal.x.add(0.5));
		const across = positionLocal.y; // -0.5 to 0.5
		const wall = shared.wall.add(BEHIND);
		const tall = shared.height.mul(1 + 2 * MARGIN); // floor to ceiling
		const out = kind === 'wall' ? wall.mul(side) : across.mul(wall).mul(2);
		const { x, z } = onPath(along.mul(shared.curve), out);
		const y = climb(along).add(kind === 'wall' ? across.mul(tall) : tall.mul(0.5 * side));
		const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
		material.positionNode = vec3(x, y, z);
		// In the fragment shader, positionLocal is the moved point, so the same two come from the plane's
		// uv, which the vertex shader leaves alone: darker towards the edges of the strip, where it meets
		// the next surface, and into the black with the distance
		const shade = mix(edge, 1, fade(0.2, 0.5, abs(uv().y.sub(0.5))).oneMinus());
		material.colorNode = vec3(...tone).mul(shade).mul(lit(span(uv().x))).mul(shared.room);
		// pushed back in the depth buffer too, so the pictures in front of the walls always win
		material.polygonOffset = true;
		material.polygonOffsetFactor = 2;
		material.polygonOffsetUnits = 2;
		room.push(scene.add(material, strip));
	};
	surface('wall', -1);
	surface('wall', 1);
	surface('floor', -1);
	surface('ceiling', 1);

	return {
		...scene.stage,

		// A picture for an element of the corridor, showing image `index`
		picture(index) {
			const map = scene.textures[index];
			// where its middle is along the path (px past the plane), how far it's turned towards the middle
			// (radians, rotateY's sign), its wall (-1 left, the inner one; 1 right, the outer one) and how
			// far it has come out of the dark (0 to 1)
			const at = { s: uniform(0), turn: uniform(0), side: uniform(1), shown: uniform(0) };

			// The path starts at the camera, straight ahead, and curves round a centre 1 / curve px to the
			// left (to the right when curve is negative). Each point, from the plane's own -0.5 to 0.5, px
			// across the picture: turned like rotateY, part of that runs along its wall and part out from it.
			const across = positionLocal.x.mul(shared.width);
			// how far along its wall the point is, from beside the camera
			const along = shared.lead.add(at.s).add(across.mul(sin(at.turn)));
			// how far from the path the point is, across the corridor (+ to the right)
			const out = at.side.mul(shared.wall).add(across.mul(cos(at.turn)));
			// Its angle round the centre: its distance along its own wall over that wall's radius (the path's
			// plus the wall's distance from it, as a share of the path's: `ring`). Each row is spaced along
			// its own wall, so on the wall inside the bend, which is shorter, the pictures keep their width and
			// gap and never run into each other.
			const ring = at.side.mul(shared.wall).mul(shared.curve).add(1);
			const { x, z } = onPath(along.mul(shared.curve).div(ring), out);
			// Each point at the ramp's height where it is (its distance along the path: along its wall, over
			// `ring`), the same climb as the room's, so the picture's top and bottom edges run with the floor
			// and the ceiling
			const y = climb(along.div(ring)).add(positionLocal.y.mul(shared.height));

			const material = new THREE.MeshBasicNodeMaterial();
			material.positionNode = vec3(x, y, z);
			// The picture cropped to its plane, darkened into the black as it fades
			const crop = cropNode(shared.width.div(shared.height), map.image.width / map.image.height);
			material.colorNode = cover(map, crop).rgb.mul(at.shown);

			return { mesh: scene.add(material), at };
		},

		// The corridor's shape for this frame; returns how many pictures to draw behind the plane (near)
		// and past it (far)
		shape({ S, width, height, step, vw, pointer, speed, size }) {
			const perspective = S.perspective;
			// how far a picture reaches out from its middle towards the camera, along the corridor
			const reach = (width / 2) * Math.sin(S.angle * DEG);
			// Drawn: from the last picture still partly in front of the camera to the far end of the fade
			const near = (perspective + reach) / step;
			const far = Math.max(1, Math.min(S.depth, size - near - 2));
			shared.width.value = width;
			shared.height.value = height;
			shared.wall.value = ((S.width / 100) * vw) / 2;
			// The bend as in variation 01 (at 1, or -1, the drawn corridor goes round once), set by the pointer
			// (eased by js/demo.js): straight with it in the middle, `steer` to the left at the screen's left
			// edge, as much to the right at its right edge; within ±0.6, past which the far pictures would come
			// back past the near ones. A curve of exactly 0 would divide by 0 in the shader, so it's kept just
			// off it: still a straight corridor.
			const bend = Math.max(-0.6, Math.min(0.6, -pointer.x * S.steer));
			const curve = (bend * 2 * Math.PI) / ((near + far) * step);
			shared.curve.value = Math.abs(curve) < 1e-9 ? 1e-9 : curve;
			shared.lead.value = perspective;
			// The climb: how high the far end of the fade is above the plane, % of a picture's height; the
			// pointer raises it by `lift` at the screen's top edge and lowers it as much at the bottom, and
			// the scroll's speed by `speedClimb` at full speed (scrolling back lowers it)
			const climb = S.climb - pointer.y * S.lift + S.speedClimb * Math.max(-1, Math.min(1, speed));
			shared.rise.value = ((climb / 100) * height) / (far * step);
			shared.step.value = step;
			shared.far.value = far;
			// the room, shown while it's on or fading
			shared.room.value = S.room;
			for (const mesh of room) mesh.visible = S.room > 0.002;
			// The camera turns towards the point of the path a third of the way down the fade: by half the
			// angle the path turns on the way there (the direction of a chord of a circle)
			const turn = (curve * (perspective + far * step * 0.35)) / 2;
			scene.aim({
				perspective,
				originX: S.originX + pointer.x * S.follow,
				originY: S.originY + pointer.y * S.follow,
				far: perspective + (far + 1) * step + 1000,
				turn,
			});
			Object.assign(layout, { step, far });
			return { near, far };
		},

		// A picture `u` pictures past the plane: along the path, and faded into the black over the last 65%
		// of the drawn depth
		place(pic, u, turn, side) {
			pic.at.s.value = u * layout.step;
			pic.at.turn.value = turn;
			pic.at.side.value = side;
			pic.at.shown.value = 1 - smooth(layout.far * 0.35, layout.far, u);
			pic.mesh.visible = true;
		},
	};
}
