import {
	type createWater,
	HEIGHT,
	PADDLE_TRAVEL,
	SHORE,
	WIDTH,
} from "./water.ts";

const { ceil, floor, max, sqrt } = Math;

export const STEPS_PER_FRAME = 8;

// One character covers 1 x 1.31 simulation units.
export const CELL_ASPECT = 1.31;
export const COLS = WIDTH;
export const ROWS = ceil(HEIGHT / CELL_ASPECT);
const FULL_CELL = 4 * CELL_ASPECT;

// The paddle and the absorbing shore stay out of view.
export const VIEW_LEFT = PADDLE_TRAVEL + 2;
export const VIEW_RIGHT = SHORE;
export const VIEW_HEIGHT = 44;

export const GLYPHS = ["·", ":", "+", "*", "#"];
export const ALPHAS = [0.5, 0.45, 0.65, 0.85, 1];

/** Turns the water into a grid of glyph levels; -1 is empty, row 0 the bottom. */
export function createRaster(water: ReturnType<typeof createWater>) {
	const coverage = new Float32Array(COLS * ROWS);
	const energy = new Float32Array(COLS * ROWS);
	const levels = new Int8Array(COLS * ROWS).fill(-1);

	function update() {
		coverage.fill(0);
		energy.fill(0);

		// Spread each particle over its four nearest characters.
		for (let p = 0; p < water.count; p++) {
			const x = water.px[p] - 0.5;
			const y = water.py[p] / CELL_ASPECT - 0.5;
			const column = floor(x);
			const row = max(0, floor(y));
			if (column < 0 || column >= COLS - 1 || row >= ROWS - 1) continue;
			const fx = x - column;
			const fy = max(0, y - row);
			const speed = sqrt(water.vx[p] ** 2 + water.vy[p] ** 2);
			const cell = row * COLS + column;
			const a = (1 - fx) * (1 - fy);
			const b = fx * (1 - fy);
			const c = (1 - fx) * fy;
			const d = fx * fy;
			coverage[cell] += a;
			coverage[cell + 1] += b;
			coverage[cell + COLS] += c;
			coverage[cell + COLS + 1] += d;
			energy[cell] += a * speed;
			energy[cell + 1] += b * speed;
			energy[cell + COLS] += c * speed;
			energy[cell + COLS + 1] += d * speed;
		}

		for (let cell = 0; cell < levels.length; cell++) {
			const filled = coverage[cell] / FULL_CELL;
			if (filled < 0.1) {
				levels[cell] = -1;
			} else if (filled <= 0.35) {
				levels[cell] = 0;
			} else {
				// Still water is faint; the faster it moves, the brighter it gets.
				const speed = energy[cell] / coverage[cell];
				levels[cell] = speed < 0.2 ? 1 : speed < 0.42 ? 2 : speed < 0.72 ? 3 : 4;
			}
		}
	}

	return { levels, update };
}
