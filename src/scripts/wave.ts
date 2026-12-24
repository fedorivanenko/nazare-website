import {
	ALPHAS,
	CELL_ASPECT,
	COLS,
	createRaster,
	GLYPHS,
	STEPS_PER_FRAME,
	VIEW_HEIGHT,
	VIEW_LEFT,
	VIEW_RIGHT,
} from "./raster.ts";
import { createWater } from "./water.ts";

const { min, max, floor, round, ceil } = Math;

// Animated on twos: 12 drawings per second.
const FRAME_MS = 1000 / 12;
const TIME_PER_FRAME = STEPS_PER_FRAME * 0.2;
// Frame shown to people who prefer reduced motion: a wave about to break.
const STILL_FRAME = 72;

const VIEW_FOCUS = 66;

export function startWave(canvas: HTMLCanvasElement) {
	const context = canvas.getContext("2d");
	if (!context) return;
	const ctx = context;

	const water = createWater();
	const raster = createRaster(water);
	const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
	// Glyphs are rasterised once per size; drawing text every frame is slow.
	const atlas = document.createElement("canvas");

	let frames = 0;
	let nextFrame = 0;
	let frameId = 0;
	let unit = 1;
	let left = 0;
	let sprite = 1;
	let pointer: { x: number; y: number } | undefined;
	let previous: { x: number; y: number } | undefined;

	function resize() {
		const ratio = min(devicePixelRatio || 1, 2);
		const width = max(1, round(canvas.clientWidth * ratio));
		const height = max(1, round(canvas.clientHeight * ratio));
		canvas.width = width;
		canvas.height = height;

		// Fill the screen, but keep enough of the wave visible on tall ones.
		unit = max(
			width / (VIEW_RIGHT - VIEW_LEFT),
			min(height / VIEW_HEIGHT, width / 48),
		);
		const visible = width / unit;
		left = min(
			VIEW_RIGHT - visible,
			max(VIEW_LEFT, VIEW_FOCUS - visible / 2),
		);

		sprite = ceil(unit * 2);
		atlas.width = sprite * GLYPHS.length;
		atlas.height = sprite;
		const atlasContext = atlas.getContext("2d");
		if (!atlasContext) return;
		const styles = getComputedStyle(canvas);
		atlasContext.font = `${unit * 1.26}px ${styles.fontFamily}`;
		atlasContext.fillStyle = styles.color;
		atlasContext.textAlign = "center";
		atlasContext.textBaseline = "middle";
		GLYPHS.forEach((glyph, index) => {
			atlasContext.fillText(glyph, (index + 0.5) * sprite, sprite / 2);
		});
	}

	function draw() {
		raster.update();
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		for (let cell = 0; cell < raster.levels.length; cell++) {
			const level = raster.levels[cell];
			if (level < 0) continue;

			const x = ((cell % COLS) + 0.5 - left) * unit;
			const y =
				canvas.height - (floor(cell / COLS) + 0.5) * CELL_ASPECT * unit;
			ctx.globalAlpha = ALPHAS[level];
			ctx.drawImage(
				atlas,
				level * sprite,
				0,
				sprite,
				sprite,
				round(x - sprite / 2),
				round(y - sprite / 2),
				sprite,
				sprite,
			);
		}
	}

	/** Drags the water along with the cursor. */
	function stir() {
		water.pointer.vx = 0;
		water.pointer.vy = 0;
		if (pointer && previous) {
			const limit = (speed: number) => min(2, max(-2, speed));
			water.pointer.x = pointer.x;
			water.pointer.y = pointer.y;
			water.pointer.vx = limit((pointer.x - previous.x) / TIME_PER_FRAME);
			water.pointer.vy = limit((pointer.y - previous.y) / TIME_PER_FRAME);
		}
		previous = pointer;
	}

	function advance() {
		for (let i = 0; i < STEPS_PER_FRAME; i++) water.step();
		frames++;
	}

	function tick(now: number) {
		if (reducedMotion.matches) {
			if (frames >= STILL_FRAME) return draw();
			advance();
		} else if (now >= nextFrame) {
			// Keep an even beat, but never try to catch up after a pause.
			nextFrame = max(nextFrame + FRAME_MS, now + FRAME_MS / 2);
			stir();
			advance();
			draw();
		}
		frameId = requestAnimationFrame(tick);
	}

	canvas.addEventListener("pointermove", (event) => {
		const rect = canvas.getBoundingClientRect();
		const scale = canvas.width / rect.width / unit;
		pointer = {
			x: left + (event.clientX - rect.left) * scale,
			y: (rect.bottom - event.clientY) * scale,
		};
	});
	const release = () => {
		pointer = undefined;
	};
	canvas.addEventListener("pointerleave", release);
	canvas.addEventListener("pointercancel", release);

	reducedMotion.addEventListener("change", () => {
		cancelAnimationFrame(frameId);
		frameId = requestAnimationFrame(tick);
	});

	const repaint = () => {
		resize();
		if (!reducedMotion.matches || frames >= STILL_FRAME) draw();
	};
	new ResizeObserver(repaint).observe(canvas);

	repaint();
	frameId = requestAnimationFrame(tick);
}
