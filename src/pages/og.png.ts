import type { APIRoute } from "astro";
import * as fontkit from "fontkit";
import sharp from "sharp";

export const prerender = true;

const asciiArt = [
	"███╗   ██╗ █████╗ ███████╗ █████╗ ██████╗ ███████╗",
	"████╗  ██║██╔══██╗╚══███╔╝██╔══██╗██╔══██╗██╔════╝",
	"██╔██╗ ██║███████║  ███╔╝ ███████║██████╔╝█████╗",
	"██║╚██╗██║██╔══██║ ███╔╝  ██╔══██║██╔══██╗██╔══╝",
	"██║ ╚████║██║  ██║███████╗██║  ██║██║  ██║███████╗",
	"╚═╝  ╚═══╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝",
];

const openedFont = fontkit.openSync("public/fonts/ServerMono-Regular.woff2");
const font = "fonts" in openedFont ? openedFont.fonts[0] : openedFont;
const fontSize = 16;
const scale = fontSize / font.unitsPerEm;

const lines = asciiArt
	.map((line, lineIndex) => {
		const run = font.layout(line);
		let x = 0;
		const glyphs = run.glyphs
			.map((glyph, glyphIndex) => {
				const position = run.positions[glyphIndex];
				const path = `<path transform="translate(${x + position.xOffset} ${position.yOffset})" d="${glyph.path.toSVG()}" />`;
				x += position.xAdvance;
				return path;
			})
			.join("");

		return `<g transform="translate(48 ${62 + lineIndex * 18}) scale(${scale} ${-scale})">${glyphs}</g>`;
	})
	.join("");

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-labelledby="title description">
  <title id="title">Nazare</title>
  <desc id="description">Nazare ASCII wordmark on a dark background.</desc>
  <rect width="1200" height="630" fill="#101010" />
  <g fill="#ffffff">${lines}</g>
</svg>`;

export const GET: APIRoute = async () => {
	const png = await sharp(new TextEncoder().encode(svg)).png().toBuffer();

	return new Response(new Uint8Array(png), {
		headers: {
			"Content-Type": "image/png",
			"Cache-Control": "public, max-age=86400, s-maxage=604800",
		},
	});
};
