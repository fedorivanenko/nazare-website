import type { APIRoute } from "astro";
import { createOgRenderer } from "../scripts/og-frame.ts";

export const prerender = true;

// The moment the lip throws over and forms a barrel.
const BARREL_FRAME = 208;

export const GET: APIRoute = async () => {
	const renderer = createOgRenderer();
	renderer.advance(BARREL_FRAME);
	const png = await renderer.render().png().toBuffer();

	return new Response(new Uint8Array(png), {
		headers: {
			"Content-Type": "image/png",
			"Cache-Control": "public, max-age=86400, s-maxage=604800",
		},
	});
};
