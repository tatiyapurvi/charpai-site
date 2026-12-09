// Variation 01's shape: two walls that bend into circles. Seen from above, each wall is the inner edge of
// a circle, the two circles side by side with a gap between them, like two eyes. The walls are closest at
// the gap and curve away from each other on both sides of it, and the pictures ride round the circles,
// curving with them. With no bend the circles are infinitely large and the walls straight.

import { createScene, THREE, TSL, cover, cropNode } from './scene.js';
import { DEG, smooth } from './utils.js';

const { uniform, positionLocal, vec3, cos, sin, max } = TSL;

export async function createStage(canvas, images) {
	const scene = await createScene(canvas, images);

	// Shared by every picture's shader, set every frame by shape()
	const shared = {
		width: uniform(1), // a picture's size, px
		height: uniform(1),
		wall: uniform(0), // the walls' distance from the middle at the gap, px
		curve: uniform(0), // 1 / the circles' radius, per px (0: straight walls)
		gap: uniform(0), // the gap's z, px
	};
	// this frame's layout, for place()
	const layout = { step: 1, gap: 0, far: 1 };

	return {
		...scene.stage,

		// A picture for an element of the corridor, showing image `index`
		picture(index) {
			const map = scene.textures[index];
			// where its middle is along its wall (px from the gap, + towards the camera), how far it's
			// turned towards the middle (radians, rotateY's sign), its wall (-1 left, 1 right) and how far
			// it has come out of the dark (0 to 1)
			const at = { s: uniform(0), turn: uniform(0), side: uniform(1), shown: uniform(0) };

			// Each point, from the plane's own -0.5 to 0.5, px across the picture. Turned like rotateY,
			// part of that runs along the wall and part straight out from it, towards the middle.
			const across = positionLocal.x.mul(shared.width);
			const along = at.s.sub(across.mul(sin(at.turn)));
			const out = across.mul(cos(at.turn));
			// Where that point of the wall is on its circle: angle from the gap, then the point, which
			// comes away from the middle by (1 − cos angle) × radius (written 2 sin² so it holds for tiny
			// angles) and down the corridor by sin angle × radius. A curve of almost 0 leaves it straight.
			const curve = max(shared.curve, 1e-9);
			const angle = along.mul(curve);
			const half = sin(angle.mul(0.5));
			const away = half.mul(half).mul(2).div(curve);
			const x = at.side.mul(shared.wall.add(away)).add(out.mul(cos(angle)));
			const z = shared.gap.add(sin(angle).div(curve)).sub(at.side.mul(out).mul(sin(angle)));

			const material = new THREE.MeshBasicNodeMaterial();
			material.positionNode = vec3(x, positionLocal.y.mul(shared.height), z);
			// The picture cropped to its plane, darkened into the black as it fades
			const crop = cropNode(shared.width.div(shared.height), map.image.width / map.image.height);
			material.colorNode = cover(map, crop).rgb.mul(at.shown);

			return { mesh: scene.add(material), at };
		},

		// The corridor's shape for this frame; returns how many pictures to draw behind the plane (near)
		// and past it (far)
		shape({ S, width, height, step, vw, pointer, speed, size }) {
			const wall = ((S.width / 100) * vw) / 2;
			const perspective = S.perspective;
			// how far a picture reaches out from its middle towards the camera, along the corridor
			const reach = (width / 2) * Math.sin(S.angle * DEG);
			// Drawn: from the last picture still partly in front of the camera (the camera sits at
			// u = -perspective / step) to the far end of the fade, as long as the elements suffice
			const near = (perspective + reach) / step;
			const far = Math.max(1, Math.min(S.depth, size - near - 2));
			// The gap between the circles, halfway down the drawn corridor, in pictures past the plane;
			// the circles' curve (1 / radius) from the bend: at 1, the drawn pictures go round once. The
			// faster the scroll, the more they bend (`speedBend` more at full speed), up to that 1.
			const gap = far / 2;
			const bend = Math.min(1, S.bend + S.speedBend * Math.min(1, Math.abs(speed)));
			shared.width.value = width;
			shared.height.value = height;
			shared.wall.value = wall;
			shared.curve.value = (bend * 2 * Math.PI) / ((near + far) * step);
			shared.gap.value = -gap * step;
			scene.aim({
				perspective,
				originX: S.originX + pointer.x * S.follow,
				originY: S.originY + pointer.y * S.follow,
				far: perspective + far * step + 1000,
			});
			Object.assign(layout, { step, gap, far });
			return { near, far };
		},

		// A picture `u` pictures past the plane: along its wall, and faded into the black over the last
		// 65% of the drawn depth
		place(pic, u, turn, side) {
			pic.at.s.value = (layout.gap - u) * layout.step;
			pic.at.turn.value = turn;
			pic.at.side.value = side;
			pic.at.shown.value = 1 - smooth(layout.far * 0.35, layout.far, u);
			pic.mesh.visible = true;
		},
	};
}
