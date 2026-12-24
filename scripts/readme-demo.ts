/**
 * Records the animation at the top of the README from the built site: a brand color goes in, a theme comes out.
 * Every frame is a screenshot taken with the page's time stopped, so the speed of the computer does not matter.
 * Usage: `bun run build && bun run readme:demo`. Needs Chrome and img2webp (`brew install webp`).
 * `bun run readme:demo --frames <folder>` also keeps the frames.
 */
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Locator } from "playwright-core";
import { startSite } from "../tests/e2e/helpers";

const FPS = 25;
const FRAME = 1000 / FPS;
const SIZE = { width: 880, height: 644 };
const COLORS = ["#0f766e", "#c026d3"];
/** GitHub shows a README about 830 px wide; the extra pixels keep text sharp on dense screens. */
const SCALE = 1.5;
const QUALITY = 80;

const output = path.resolve(import.meta.dir, "../docs/images/demo.webp");
const keep = process.argv.indexOf("--frames");
const folder = keep > 0 ? path.resolve(process.argv[keep + 1]) : await mkdtemp(path.join(tmpdir(), "readme-demo-"));
await mkdir(folder, { recursive: true });

const site = await startSite();
const { page, errors } = await site.open("/", { viewport: SIZE, deviceScaleFactor: SCALE });

// The header shows a live star count, which has no place in a picture. The pointer is drawn, because screenshots leave it out.
await page.addInitScript(() => {
	addEventListener("DOMContentLoaded", () => {
		const style = document.createElement("style");
		style.textContent = `
			body > header, header:has(nav) { display: none !important }
			html { scrollbar-width: none; scroll-behavior: auto !important }
			input { caret-animation: manual }
			#demo-pointer { position: fixed; z-index: 9999; left: 0; top: 0; width: 26px; pointer-events: none; transform-origin: 4px 3px; filter: drop-shadow(0 2px 3px rgb(0 0 0 / .45)) }`;
		document.head.append(style);
		document.body.insertAdjacentHTML(
			"beforeend",
			'<svg id="demo-pointer" viewBox="0 0 26 30"><path d="M4 3v20.5l5.3-4.9 3.5 8 4-1.8-3.5-7.8h7.2z" fill="#fff" stroke="#18181b" stroke-width="1.6" stroke-linejoin="round"/></svg>',
		);
	});
});
await page.clock.install();
await page.reload();
await page.clock.pauseAt(Date.now() + 60_000);

const pointer = { x: 690, y: 545, scale: 1 };
const frames: { file: string; ms: number }[] = [];
let last: Buffer | undefined;

async function frame() {
	await page.mouse.move(pointer.x, pointer.y);
	await page.clock.runFor(FRAME);
	await page.evaluate(
		({ x, y, scale, step }) => {
			document.querySelector<SVGElement>("#demo-pointer")!.style.transform = `translate(${x - 4}px, ${y - 3}px) scale(${scale})`;
			// CSS transitions ignore the stopped clock, so they are moved by hand.
			for (const animation of document.getAnimations()) {
				const paused = animation.playState === "paused";
				animation.pause();
				animation.currentTime = paused ? Number(animation.currentTime) + step : 0;
			}
		},
		{ ...pointer, step: FRAME },
	);
	const picture = await page.screenshot({ caret: "initial" });
	// A still moment is one long frame.
	if (last?.equals(picture)) {
		frames.at(-1)!.ms += FRAME;
		return;
	}
	last = picture;
	const file = path.join(folder, `${String(frames.length).padStart(4, "0")}.png`);
	await Bun.write(file, picture);
	frames.push({ file, ms: FRAME });
}

const framesIn = (ms: number) => Math.max(1, Math.round(ms / FRAME));
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

async function hold(ms: number) {
	for (let index = framesIn(ms); index > 0; index--) await frame();
}

async function moveTo(target: Locator, ms: number, at = 0.5) {
	const box = (await target.boundingBox())!;
	const from = { ...pointer };
	const to = { x: box.x + box.width * at, y: box.y + box.height * 0.7 };
	for (let index = 1, total = framesIn(ms); index <= total; index++) {
		const t = ease(index / total);
		pointer.x = from.x + (to.x - from.x) * t;
		pointer.y = from.y + (to.y - from.y) * t;
		await frame();
	}
}

async function click(clickCount = 1) {
	pointer.scale = 0.82;
	await hold(80);
	await page.mouse.click(pointer.x, pointer.y, { clickCount });
	pointer.scale = 1;
}

const field = page.locator("[data-hero-color]");
await hold(500);
await moveTo(field, 640, 0.6);
for (const color of COLORS) {
	await click(3);
	await hold(200);
	for (const letter of color) {
		await page.keyboard.type(letter);
		await hold(80);
	}
	await hold(960);
}

await moveTo(page.getByRole("button", { name: "Get this theme" }), 480, 0.88);
await click();
await page.waitForURL("**/generator/theme/**");
await page.waitForLoadState();
await hold(600);

// Down to the samples with the install command under them.
const install = page.locator("[data-shadcn-note]");
const distance = await install.evaluate((element) => element.getBoundingClientRect().bottom + 40 - innerHeight);
for (let index = 1, total = framesIn(900); index <= total; index++) {
	await page.evaluate((y) => scrollTo(0, y), distance * ease(index / total));
	await frame();
}
await hold(480);
await moveTo(page.locator("[data-shadcn-file]"), 480, 0.9);
await click();
await hold(320);
await moveTo(page.locator("[data-shadcn-copy]"), 520, 0.64);
await click();
// Ends before the button goes back from "Copied".
await hold(1320);

await site.close();
if (errors.length) throw new Error(errors.join("\n"));

const encoder = Bun.spawnSync(
	["img2webp", "-loop", "0", "-lossy", "-q", String(QUALITY), "-m", "4", ...frames.flatMap(({ file, ms }) => ["-d", String(ms), file]), "-o", output],
	{ stderr: "inherit" },
);
if (keep < 0) await rm(folder, { recursive: true });
if (!encoder.success) throw new Error("img2webp could not write the animation");
const seconds = frames.reduce((sum, { ms }) => sum + ms, 0) / 1000;
console.log(`${output}: ${seconds.toFixed(1)} s, ${Math.round(Bun.file(output).size / 1024)} KB`);
