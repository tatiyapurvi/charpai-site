// The three.js scene every stage draws in: WebGPU, falling back to WebGL 2 by itself (add ?webgl to
// the URL to force it). A stage (js/circles.js, js/field.js…) adds its meshes: planes whose points its
// shaders (TSL) place, or plain meshes it places itself.
//
// Space is in CSS px: the camera sits `perspective` px in front of the plane where a picture is drawn at
// its own size, as with CSS perspective, and the perspective origin moves the camera across that plane
// without moving the plane (an off-axis frustum, see aim()).

import * as THREE from './three.webgpu.min.js';

export { THREE };
export const TSL = THREE.TSL;

const { texture, uv, vec2, float, min } = TSL;

// A white gallery's surfaces (08's room, 09, 11, 12): each one's white, and how dark it gets where it
// meets the next surface
export const GALLERY = {
	wall: [[0.93, 0.925, 0.91], 0.82],
	floor: [[0.8, 0.79, 0.77], 0.8],
	ceiling: [[0.95, 0.945, 0.935], 0.86],
};

// An image cropped to fill its plane, like object-fit: cover. crop: the share of the image the plane
// shows, across and up (a vec2); at: the point on the plane, 0…1 each way
export const cover = (map, crop, at = uv()) => texture(map, at.sub(0.5).mul(crop).add(0.5));

// That share, for a plane of `ratio` (width / height) showing an image of `imageRatio`: set on a Vector2
// (a uniform's value)…
export const cropTo = (crop, ratio, imageRatio) => {
	const fit = ratio / imageRatio;
	crop.set(Math.min(fit, 1), Math.min(1 / fit, 1));
};

// …or worked out in the shader, when the plane's ratio is a node
export const cropNode = (ratio, imageRatio) => {
	const fit = ratio.div(imageRatio);
	return vec2(min(fit, 1), min(fit.reciprocal(), 1));
};

// sin(a) / a as a short series (good to 3 radians), so it holds at 0: what places the points of a surface
// bent into an arc (04's bow, 07's prints)
export const sinc = (a) => {
	const a2 = a.mul(a);
	return float(1).sub(a2.div(6)).add(a2.mul(a2).div(120)).sub(a2.mul(a2).mul(a2).div(5040));
};

// A perspective camera whose frustum the scene sets (left, right, top, bottom at the near plane) instead
// of a field of view. The renderer calls updateProjectionMatrix() when it sets the camera's coordinate
// system, so the frustum lives here and survives that.
class CorridorCamera extends THREE.PerspectiveCamera {
	updateProjectionMatrix() {
		if (!this.frustum) return super.updateProjectionMatrix();
		const { left, right, top, bottom } = this.frustum;
		this.projectionMatrix.makePerspective(left, right, top, bottom, this.near, this.far, this.coordinateSystem, this.reversedDepth);
		this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
	}
}

export async function createScene(canvas, images) {
	const renderer = new THREE.WebGPURenderer({
		canvas,
		antialias: true,
		alpha: true,
		forceWebGL: new URLSearchParams(window.location.search).has('webgl'),
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	renderer.setClearColor(0x000000, 0); // the page's colour shows through
	renderer.setSize(window.innerWidth, window.innerHeight);
	await renderer.init();

	const scene = new THREE.Scene();
	const camera = new CorridorCamera();
	camera.near = 1;

	// A texture from an image file, decoded at full size (a page <img> reports its size on the page, and
	// three.js would upload only that much of it). Seen along a wall, a picture is at a steep angle, so
	// anisotropic filtering keeps it sharp.
	const anisotropy = Math.min(8, renderer.getMaxAnisotropy());
	const load = async (src) => {
		const image = new Image();
		image.src = src;
		await image.decode();
		const map = new THREE.Texture(image);
		map.colorSpace = THREE.SRGBColorSpace;
		map.anisotropy = anisotropy;
		map.needsUpdate = true;
		renderer.initTexture(map);
		return map;
	};
	// One texture per picture
	const textures = await Promise.all(images.map((img) => load(img.currentSrc || img.src)));

	// Columns of points across each picture, so it can curve along its wall
	const geometry = new THREE.PlaneGeometry(1, 1, 32, 1);

	// A pass over the whole image after the scene, when a variation asks for one (04's streak), and the
	// scene drawn into its own image for it
	let pipeline = null;
	let scenePass = null;

	const resize = () => renderer.setSize(window.innerWidth, window.innerHeight);
	const render = () => (pipeline ? pipeline.render() : renderer.render(scene, camera));
	// Every picture's shader compiled before the corridor shows, the hidden ones and those out of view
	// too. three.js doesn't draw a picture until its shader is ready, so one compiled later would pop
	// in late, or blink while scrolling. With a pass, the pictures are drawn into the pass's own image,
	// not the screen, so that's what they're compiled for, after one render that sets the pass up.
	const compile = async () => {
		const meshes = scene.children;
		const before = meshes.map((mesh) => [mesh.visible, mesh.frustumCulled]);
		for (const mesh of meshes) {
			mesh.visible = true;
			mesh.frustumCulled = false;
		}
		if (pipeline) {
			pipeline.render();
			await scenePass.compileAsync(renderer);
		} else {
			await renderer.compileAsync(scene, camera);
		}
		meshes.forEach((mesh, i) => ([mesh.visible, mesh.frustumCulled] = before[i]));
		pipeline?.render();
	};

	return {
		textures,
		camera,
		// What every stage hands on to its view as it is: resizing, compiling, drawing, and hiding a piece
		stage: {
			resize,
			compile,
			render,
			hide(item) {
				item.mesh.visible = false;
			},
		},
		// A mesh with the material its shape made: a picture's plane, or another geometry. It stays at the
		// origin, its material's positionNode giving world positions; or, `placed`, it's a plain mesh the
		// stage places by its position, turn and scale, which three.js can then cull and sort far to near.
		add(material, shape = geometry, { placed = false } = {}) {
			const mesh = new THREE.Mesh(shape, material);
			mesh.frustumCulled = placed;
			mesh.matrixAutoUpdate = placed;
			mesh.visible = false;
			scene.add(mesh);
			return mesh;
		},
		// The camera at the perspective origin (originX, originY, % of the screen), `perspective` px in
		// front of the plane, looking straight ahead. The frustum is set so that the plane fills the screen
		// exactly, wherever the camera is across it, as CSS perspective-origin does. far: how far the camera
		// sees, px; turn: how far it turns to the left (radians, negative to the right), on the spot; shift:
		// everything moved on the screen by { x, y } px (right, down), near and far alike, like a lens shift;
		// widen: the view that many times wider from the same spot (1: as it is).
		aim({ perspective, originX = 50, originY = 50, far, turn = 0, shift = { x: 0, y: 0 }, widen = 1 }) {
			const w = window.innerWidth;
			const h = window.innerHeight;
			const cx = (originX / 100 - 0.5) * w;
			const cy = -(originY / 100 - 0.5) * h;
			camera.position.set(cx, cy, perspective);
			camera.rotation.set(0, turn, 0);
			camera.updateMatrixWorld();
			const scale = (camera.near / perspective) * widen;
			camera.far = far;
			camera.frustum = {
				left: (-w / 2 - cx - shift.x) * scale,
				right: (w / 2 - cx - shift.x) * scale,
				top: (h / 2 - cy + shift.y) * scale,
				bottom: (-h / 2 - cy + shift.y) * scale,
			};
			camera.updateProjectionMatrix();
		},
		// Draw through a pass over the whole image: output(scenePass) is each pixel's colour, from the
		// scene drawn into a texture (TSL's pass())
		post(output) {
			scenePass = TSL.pass(scene, camera);
			pipeline = new THREE.RenderPipeline(renderer, output(scenePass));
		},
	};
}
