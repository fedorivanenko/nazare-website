// Renders one full wave to public/og.mp4 for link previews.
// Run with `pnpm og:video` after changing the wave. Needs ffmpeg.
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
	createOgRenderer,
	OG_HEIGHT,
	OG_WIDTH,
} from "../src/scripts/og-frame.ts";

const FIRST_FRAME = 130;
const FRAME_COUNT = 144;

const ffmpeg = spawn(
	"ffmpeg",
	[
		...["-y", "-loglevel", "error"],
		...["-f", "rawvideo", "-pix_fmt", "rgb24"],
		...["-s", `${OG_WIDTH}x${OG_HEIGHT}`, "-r", "12", "-i", "-"],
		...["-c:v", "libx264", "-preset", "slow", "-crf", "24"],
		...["-pix_fmt", "yuv420p", "-r", "24", "-movflags", "+faststart"],
		"public/og.mp4",
	],
	{ stdio: ["pipe", "inherit", "inherit"] },
);
const closed = once(ffmpeg, "close");

const renderer = createOgRenderer();
renderer.advance(FIRST_FRAME);
for (let frame = 0; frame < FRAME_COUNT; frame++) {
	const pixels = await renderer.render().removeAlpha().raw().toBuffer();
	if (!ffmpeg.stdin.write(pixels)) await once(ffmpeg.stdin, "drain");
	renderer.advance(1);
}
ffmpeg.stdin.end();

const [code] = await closed;
if (code !== 0) throw new Error(`ffmpeg exited with code ${code}`);
