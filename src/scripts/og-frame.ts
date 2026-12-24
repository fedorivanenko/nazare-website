import * as fontkit from "fontkit";
import sharp from "sharp";
import {
	ALPHAS,
	CELL_ASPECT,
	COLS,
	createRaster,
	GLYPHS,
	STEPS_PER_FRAME,
	VIEW_LEFT,
	VIEW_RIGHT,
} from "./raster.ts";
import { createWater } from "./water.ts";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** Runs the homepage wave off-screen and renders frames for link previews. */
export function createOgRenderer() {
	const water = createWater();
	const raster = createRaster(water);
	const unit = OG_WIDTH / (VIEW_RIGHT - VIEW_LEFT);

	// Outlines, because the build machine may not have a monospace font.
	const opened = fontkit.openSync("public/fonts/CommitMono-400-Regular.otf");
	const font = "fonts" in opened ? opened.fonts[0] : opened;
	const scale = (unit * 1.5) / font.unitsPerEm;
	const symbols = GLYPHS.map((character, level) => {
		const glyph = font.layout(character).glyphs[0];
		const baseline = font.capHeight / 2;
		return `<path id="g${level}" opacity="${ALPHAS[level]}" transform="scale(${scale} ${-scale}) translate(${-glyph.advanceWidth / 2} ${-baseline})" d="${glyph.path.toSVG()}"/>`;
	}).join("");

	function advance(frames: number) {
		for (let i = 0; i < frames * STEPS_PER_FRAME; i++) water.step();
	}

	function render() {
		raster.update();
		let cells = "";
		raster.levels.forEach((level, cell) => {
			if (level < 0) return;
			const x = ((cell % COLS) + 0.5 - VIEW_LEFT) * unit;
			const y =
				OG_HEIGHT - (Math.floor(cell / COLS) + 0.5) * CELL_ASPECT * unit;
			if (x < 0 || x > OG_WIDTH || y < 0) return;
			cells += `<use href="#g${level}" x="${x.toFixed(1)}" y="${y.toFixed(1)}"/>`;
		});
		return sharp(
			Buffer.from(
				`<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}"><defs>${symbols}</defs><rect width="100%" height="100%" fill="#101010"/><g fill="#e7e8df">${cells}</g></svg>`,
			),
		);
	}

	return { advance, render };
}
