// A picture hung on a white wall, as 11 and 12 draw it: the picture, flat against its wall and cropped to
// fill its plane; a soft shadow just behind it; and beside it a small label, a white card with three lines
// of grey type. Each is a plain plane the stage places, fading into the distance the stage's own way.

import { THREE, TSL, cover, cropNode } from './scene.js';

const { uv, vec2, vec3, float, modelScale, abs, min, max, mix, smoothstep, length, fwidth } = TSL;

// scene: the shared scene (js/scene.js). hazed(colour): that colour faded into the distance; away(): how far
// into the haze a point is, 0…1, where a shadow fades out; blur: a shadow's soft edge, px (a uniform); dark:
// how dark a shadow is, 0…1
export function createHung(scene, { hazed, away, blur, dark }) {
	const plane = new THREE.PlaneGeometry(1, 1);
	// plain meshes, placed by their position, turn and scale
	const flat = (material) => scene.add(material, plane, { placed: true });

	// A picture's material, one per image, cropped to fill the mesh it's on (its scale's width / height)
	const pictures = scene.textures.map((map) => {
		const material = new THREE.MeshBasicNodeMaterial();
		material.colorNode = hazed(cover(map, cropNode(modelScale.x.div(modelScale.y), map.image.width / map.image.height)).rgb);
		return material;
	});

	// A picture's shadow on its wall: soft all round, `blur` px, fading with the haze
	const shadow = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
	{
		const size = modelScale.xy;
		const out = max(abs(uv().sub(0.5).mul(size)).sub(size.mul(0.5).sub(blur)), vec2(0));
		const soft = float(1).sub(smoothstep(0, blur, length(out)));
		shadow.colorNode = vec3(0.3, 0.29, 0.27);
		shadow.opacityNode = soft.mul(dark).mul(float(1).sub(away()));
	}

	// A picture's label: a small white card with three lines of grey type
	const label = new THREE.MeshBasicNodeMaterial();
	{
		const at = uv();
		const line = (from, to, end) => {
			const soft = max(fwidth(at.x), 0.001);
			return smoothstep(from - 0.01, from, at.y).sub(smoothstep(to, to + 0.01, at.y)).mul(smoothstep(0.1, 0.11, at.x)).mul(float(1).sub(smoothstep(end, soft.add(end), at.x)));
		};
		const ink = min(line(0.68, 0.76, 0.86).add(line(0.5, 0.56, 0.6)).add(line(0.29, 0.35, 0.7)), 1);
		label.colorNode = hazed(mix(vec3(0.95, 0.945, 0.935), vec3(0.45, 0.44, 0.43), ink));
	}

	return {
		picture: (index) => ({ mesh: flat(pictures[index]) }),
		// drawn after the walls, before whatever is nearer
		shadow: () => {
			const mesh = flat(shadow);
			mesh.renderOrder = 1;
			return { mesh };
		},
		label: () => ({ mesh: flat(label) }),

		// A flat piece (picture, shadow, label) with its middle at x, y, z, facing `turn` (radians about y),
		// `width` × `height` px
		place(item, { x, y, z, turn, width, height }) {
			item.mesh.position.set(x, y, z);
			item.mesh.rotation.set(0, turn, 0);
			item.mesh.scale.set(width, height, 1);
			item.mesh.visible = true;
		},
	};
}
