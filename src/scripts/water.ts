/**
 * A small 2D water simulation (MLS-MPM: particles carry the water, a grid
 * resolves pressure). A paddle on the left pushes swells towards a sloping
 * seabed on the right, where they steepen and break on their own.
 */
const { cos, PI, sqrt, min, max, floor } = Math;

export const WIDTH = 116;
export const HEIGHT = 52;

const STEP = 0.2;
const GRAVITY = 0.025;
const REST_DENSITY = 4;
const STIFFNESS = 3.5;
const VISCOSITY = 0.005;
const MAX_SPEED = 2.5;

const SEA_LEVEL = 17;
const WALL = 2;
export const SHORE = 104;

const PADDLE_PERIOD = 230;
const PADDLE_PUSH = 80;
export const PADDLE_TRAVEL = 20;

/** Height of the seabed: flat, then a ramp up to the beach. */
export function seabed(x: number) {
	const ramp = min(1, max(0, (x - 34) / 66));
	return WALL + 16 * ramp;
}

/** The paddle shoves forward quickly, then eases back slowly. */
function paddleAt(time: number) {
	const t = time % PADDLE_PERIOD;
	const progress =
		t < PADDLE_PUSH
			? t / PADDLE_PUSH
			: 1 - (t - PADDLE_PUSH) / (PADDLE_PERIOD - PADDLE_PUSH);
	return WALL + PADDLE_TRAVEL * (0.5 - 0.5 * cos(progress * PI));
}

export function createWater() {
	const seeds: number[] = [];
	for (let y = 0.25; y < SEA_LEVEL; y += 0.5)
		for (let x = WALL + 0.25; x < WIDTH - WALL; x += 0.5)
			if (y > seabed(x)) seeds.push(x, y);

	const count = seeds.length / 2;
	const px = new Float32Array(count);
	const py = new Float32Array(count);
	const vx = new Float32Array(count);
	const vy = new Float32Array(count);
	// Affine velocity matrix per particle; this is what preserves swirl.
	const cxx = new Float32Array(count);
	const cxy = new Float32Array(count);
	const cyx = new Float32Array(count);
	const cyy = new Float32Array(count);
	for (let p = 0; p < count; p++) {
		px[p] = seeds[p * 2];
		py[p] = seeds[p * 2 + 1];
	}

	const mass = new Float32Array(WIDTH * HEIGHT);
	const gx = new Float32Array(WIDTH * HEIGHT);
	const gy = new Float32Array(WIDTH * HEIGHT);
	const wx = new Float32Array(3);
	const wy = new Float32Array(3);
	const bed = Float32Array.from({ length: WIDTH }, (_, x) => seabed(x));
	const pointer = { x: 0, y: 0, vx: 0, vy: 0, radius: 6 };
	let time = 0;

	function weights(fx: number, fy: number) {
		wx[0] = 0.5 * (0.5 - fx) ** 2;
		wx[1] = 0.75 - fx * fx;
		wx[2] = 0.5 * (0.5 + fx) ** 2;
		wy[0] = 0.5 * (0.5 - fy) ** 2;
		wy[1] = 0.75 - fy * fy;
		wy[2] = 0.5 * (0.5 + fy) ** 2;
	}

	function step() {
		time += STEP;
		const paddle = paddleAt(time);
		const paddleSpeed = (paddle - paddleAt(time - STEP)) / STEP;

		mass.fill(0);
		gx.fill(0);
		gy.fill(0);

		// Particles to grid: mass and momentum.
		for (let p = 0; p < count; p++) {
			const cx = floor(px[p]);
			const cy = floor(py[p]);
			weights(px[p] - cx - 0.5, py[p] - cy - 0.5);
			for (let i = 0; i < 3; i++) {
				const dx = cx + i - 0.5 - px[p];
				for (let j = 0; j < 3; j++) {
					const dy = cy + j - 0.5 - py[p];
					const w = wx[i] * wy[j];
					const cell = (cy + j - 1) * WIDTH + cx + i - 1;
					mass[cell] += w;
					gx[cell] += w * (vx[p] + cxx[p] * dx + cxy[p] * dy);
					gy[cell] += w * (vy[p] + cyx[p] * dx + cyy[p] * dy);
				}
			}
		}

		// Particles to grid: pressure and viscosity.
		for (let p = 0; p < count; p++) {
			const cx = floor(px[p]);
			const cy = floor(py[p]);
			weights(px[p] - cx - 0.5, py[p] - cy - 0.5);
			let density = 0;
			for (let i = 0; i < 3; i++)
				for (let j = 0; j < 3; j++)
					density +=
						wx[i] * wy[j] * mass[(cy + j - 1) * WIDTH + cx + i - 1];

			const ratio = density / REST_DENSITY;
			const pressure = max(0, STIFFNESS * (ratio ** 4 - 1));
			const scale = (-4 * STEP) / density;
			const sxx = scale * (-pressure + 2 * VISCOSITY * cxx[p]);
			const syy = scale * (-pressure + 2 * VISCOSITY * cyy[p]);
			const sxy = scale * VISCOSITY * (cxy[p] + cyx[p]);
			for (let i = 0; i < 3; i++) {
				const dx = cx + i - 0.5 - px[p];
				for (let j = 0; j < 3; j++) {
					const dy = cy + j - 0.5 - py[p];
					const w = wx[i] * wy[j];
					const cell = (cy + j - 1) * WIDTH + cx + i - 1;
					gx[cell] += w * (sxx * dx + sxy * dy);
					gy[cell] += w * (sxy * dx + syy * dy);
				}
			}
		}

		// Grid: gravity, pointer and boundaries.
		for (let y = 0; y < HEIGHT; y++) {
			for (let x = 0; x < WIDTH; x++) {
				const cell = y * WIDTH + x;
				if (mass[cell] <= 0) continue;
				let u = gx[cell] / mass[cell];
				let v = gy[cell] / mass[cell] - GRAVITY * STEP;

				if (pointer.vx || pointer.vy) {
					const dx = x + 0.5 - pointer.x;
					const dy = y + 0.5 - pointer.y;
					const reach =
						1 - (dx * dx + dy * dy) / (pointer.radius * pointer.radius);
					if (reach > 0) {
						u += (pointer.vx - u) * reach * 0.12;
						v += (pointer.vy - v) * reach * 0.12;
					}
				}

				if (y + 0.5 < bed[x] + 0.5) {
					// Slide along the seabed, never through it.
					const slope = bed[min(WIDTH - 1, x + 1)] - bed[x];
					const into = (v - u * slope) / (1 + slope * slope);
					if (into < 0) {
						u += into * slope;
						v -= into;
					}
				}
				if (x + 0.5 < paddle + 0.5) u = max(u, paddleSpeed);
				// Soak up energy past the visible area so waves don't bounce back.
				if (x > SHORE) {
					u *= 0.97;
					v = min(v, 0);
				}
				if (x >= WIDTH - WALL - 1) u = min(u, 0);
				if (y >= HEIGHT - WALL - 1) v = min(v, 0);
				gx[cell] = u;
				gy[cell] = v;
			}
		}

		// Grid back to particles.
		for (let p = 0; p < count; p++) {
			const cx = floor(px[p]);
			const cy = floor(py[p]);
			weights(px[p] - cx - 0.5, py[p] - cy - 0.5);
			let u = 0;
			let v = 0;
			let xx = 0;
			let xy = 0;
			let yx = 0;
			let yy = 0;
			for (let i = 0; i < 3; i++) {
				const dx = cx + i - 0.5 - px[p];
				for (let j = 0; j < 3; j++) {
					const dy = cy + j - 0.5 - py[p];
					const w = wx[i] * wy[j];
					const cell = (cy + j - 1) * WIDTH + cx + i - 1;
					const wu = w * gx[cell];
					const wv = w * gy[cell];
					u += wu;
					v += wv;
					xx += wu * dx;
					xy += wu * dy;
					yx += wv * dx;
					yy += wv * dy;
				}
			}
			const speed = sqrt(u * u + v * v);
			const limit = speed > MAX_SPEED ? MAX_SPEED / speed : 1;
			vx[p] = u * limit;
			vy[p] = v * limit;
			cxx[p] = xx * 4;
			cxy[p] = xy * 4;
			cyx[p] = yx * 4;
			cyy[p] = yy * 4;
			px[p] = min(WIDTH - WALL, max(paddle, px[p] + vx[p] * STEP));
			py[p] = min(
				HEIGHT - WALL,
				max(seabed(px[p]), py[p] + vy[p] * STEP),
			);
		}
	}

	return { count, px, py, vx, vy, pointer, step };
}
