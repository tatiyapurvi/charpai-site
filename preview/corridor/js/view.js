// What every view shares. A view places a variation's pictures on its stage as the scroll moves: js/demo.js
// makes it (count, stage, live, size), calls render(progress) every frame and resize() when the screen
// changes, eases its `pointer` and sets its `speed`.

export class View {
	// stage: the variation's, which draws the pictures; live: the settings as they're drawn (eased by js/demo.js)
	constructor(stage, live) {
		this.stage = stage;
		this.live = live;
		// -1…1 from the middle of the screen, eased by js/demo.js
		this.pointer = { x: 0, y: 0 };
		// how fast the scroll is moving, set by js/demo.js every frame: 1 at full speed, below 0 scrolling back
		this.speed = 0;
		// counts the frames drawn, for place() and sweep()
		this.frame = 0;
	}

	resize() {
		this.vw = window.innerWidth;
		this.vh = window.innerHeight;
		this.stage.resize();
		this.state = null;
	}

	// How fast the scroll is moving either way, 0…1
	get pace() {
		return Math.min(1, Math.abs(this.speed));
	}

	// Whether there's anything new to draw: the scroll, the speed, the pointer, the screen or the settings (or
	// whatever else the view passes) has changed since the last frame drawn
	changed(...values) {
		const state = [...values, this.speed, this.pointer.x, this.pointer.y, this.vw, this.vh, ...Object.values(this.live)].join();
		if (state === this.state) return false;
		this.state = state;
		this.frame++;
		return true;
	}

	// A piece placed on the stage this frame…
	place(item, spec) {
		this.stage.place(item, spec);
		this.keep(item);
	}

	// …or one the view placed its own way…
	keep(item) {
		item.frame = this.frame;
	}

	// …and of all the pieces, those that weren't, hidden
	sweep(items) {
		for (const item of items) if (item.frame !== this.frame) this.stage.hide(item);
	}
}
