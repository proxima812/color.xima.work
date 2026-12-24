/**
 * Generates the link preview pictures of the pages that have no gradient or palette of their own:
 * `public/og-default.jpg` for the site and `public/og-theme.jpg` for the theme generator (1200x630, JPEG q90).
 * Run with: bun run og
 *
 * Your installed Chrome renders them. The samples take their colors from the real `createTheme`, the tiles
 * from `src/styles/gradients.css` and `src/data/palettes.ts`, so the pictures show what the site gives.
 */

import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { SEO_CONFIG } from "../src/config/seo";
import { readyPalettes } from "../src/data/palettes";
import { createTheme } from "../src/lib/color";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GRADIENTS_CSS = join(ROOT, "src", "styles", "gradients.css");

const { width: WIDTH, height: HEIGHT } = SEO_CONFIG.ogImageSize;

/** The example colors of the landing page and of the theme generator. */
const HOME_BRAND = "#ff5a1f";
const THEME_BRAND = "#7c3aed";

/** Validated against gradients.css and palettes.ts below. */
const TILE_GRADIENTS = ["radial-mesh-amethyst-cloud", "radial-conic-aurora-wheel", "radial-glow-aurora-cyan"];
const TILE_PALETTES = ["tomato-basil", "blueprint", "tropic"];

const BARS = [45, 70, 55, 90, 65];

function sample(brand, mode) {
	const c = createTheme(brand)[mode];
	const bars = BARS.map((height, index) => `<i style="height:${height}%;background:${c[`chart-${index + 1}`]}"></i>`).join("");
	return `<div class="sample" style="background:${c.background};color:${c.foreground};border-color:${c.border}">
		<div class="row"><b>Acme</b><u style="color:${c.link}">Pricing</u></div>
		<h2>Ship it this week</h2>
		<p style="color:${c["muted-foreground"]}">Plan the work and see who is stuck.</p>
		<div class="buttons">
			<span style="background:${c.primary};color:${c["primary-foreground"]}">Start free</span>
			<span style="background:${c.secondary};color:${c["secondary-foreground"]}">Demo</span>
		</div>
		<div class="chart" style="background:${c.card};border-color:${c.border}">${bars}</div>
	</div>`;
}

function paletteTile(name) {
	const entry = readyPalettes.find((palette) => palette.name === name);
	if (!entry) throw new Error(`Palette ${name} is missing from src/data/palettes.ts`);
	return `<div class="tile bands">${entry.colors.map((color) => `<i style="background:${color}"></i>`).join("")}</div>`;
}

const tiles = TILE_GRADIENTS.flatMap((className, index) => [
	`<div class="tile ${className}" data-gradient></div>`,
	paletteTile(TILE_PALETTES[index]),
]);

const samples = (brand) => sample(brand, "light") + sample(brand, "dark");

const chip = (brand) => `<span class="chip"><i style="background:${brand}"></i>${brand}</span>`;

const PICTURES = {
	"og-default.jpg": `
		<header><div><h1>One brand color in.<br>A light and dark site theme out.</h1></div>${chip(HOME_BRAND)}</header>
		<main class="with-tiles">${samples(HOME_BRAND)}<div class="tiles">${tiles.join("")}</div></main>
		<footer><b>color.xima</b><span>Themes, palettes and gradients to copy</span></footer>`,
	"og-theme.jpg": `
		<header><div><h1>Turn one color into<br>a shadcn/ui theme</h1></div>${chip(THEME_BRAND)}</header>
		<main>${samples(THEME_BRAND)}</main>
		<footer><b>color.xima</b><span>Light and dark, ready to paste</span></footer>`,
};

const STYLE = `
	* { box-sizing: border-box; margin: 0; padding: 0; }
	body {
		display: flex; flex-direction: column; gap: 30px; width: ${WIDTH}px; height: ${HEIGHT}px; padding: 44px 48px 32px; overflow: hidden;
		background: #09090b; color: #fafafa; -webkit-font-smoothing: antialiased;
		font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", "Helvetica Neue", Arial, sans-serif;
	}
	header, footer, .row { display: flex; align-items: center; justify-content: space-between; }
	h1 { font-size: 60px; font-weight: 700; line-height: 1.06; letter-spacing: -0.035em; }
	.chip { display: flex; align-items: center; gap: 14px; padding: 12px 22px 12px 12px; border: 1px solid #3f3f46; border-radius: 18px; background: #18181b; font-size: 28px; font-weight: 600; }
	.chip i { width: 44px; height: 44px; border-radius: 10px; }
	main { display: grid; flex: 1; min-height: 0; grid-template-columns: 1fr 1fr; gap: 20px; }
	main.with-tiles { grid-template-columns: 1fr 1fr 260px; }
	.sample { display: flex; flex-direction: column; min-width: 0; padding: 22px 26px; overflow: hidden; border: 1px solid; border-radius: 22px; }
	.row { font-size: 19px; }
	.row u { text-underline-offset: 5px; }
	h2 { margin-top: 16px; font-size: 33px; font-weight: 650; letter-spacing: -0.03em; white-space: nowrap; }
	p { margin-top: 5px; font-size: 18px; white-space: nowrap; }
	.buttons { display: flex; gap: 10px; margin-top: 16px; font-size: 19px; font-weight: 600; }
	.buttons span { padding: 10px 18px; border-radius: 11px; }
	.chart { display: flex; flex: 1; min-height: 0; align-items: end; gap: 10px; margin-top: 18px; padding: 14px 16px 0; border: 1px solid; border-radius: 14px 14px 0 0; margin-bottom: -23px; }
	.chart i { flex: 1; border-radius: 6px 6px 0 0; }
	.tiles { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: repeat(3, 1fr); gap: 14px; }
	.tile { border-radius: 16px; box-shadow: none !important; }
	.bands { display: flex; overflow: hidden; }
	.bands i { flex: 1; }
	footer { font-size: 26px; color: #a1a1aa; }
	footer b { font-size: 34px; font-weight: 700; letter-spacing: -0.035em; color: #fafafa; }
`;

async function main() {
	const css = readFileSync(GRADIENTS_CSS, "utf8");
	const missing = TILE_GRADIENTS.filter((className) => !new RegExp(`\\.${className}\\s*\\{`).test(css));
	if (missing.length > 0) {
		throw new Error(`These gradient classes are missing from gradients.css: ${missing.join(", ")}`);
	}

	const workDir = join(tmpdir(), `color-xima-og-${process.pid}`);
	mkdirSync(workDir, { recursive: true });
	const browser = await chromium.launch({ channel: "chrome" });
	try {
		const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
		for (const [name, body] of Object.entries(PICTURES)) {
			const htmlPath = join(workDir, "og.html");
			writeFileSync(
				htmlPath,
				`<!doctype html><html lang="en"><meta charset="utf-8"><link rel="stylesheet" href="${pathToFileURL(GRADIENTS_CSS).href}"><style>${STYLE}</style><body>${body}</body></html>`,
				"utf8",
			);
			await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
			const empty = await page.evaluate(() =>
				[...document.querySelectorAll("[data-gradient]")].some((tile) => getComputedStyle(tile).backgroundImage === "none"),
			);
			if (empty) throw new Error("gradients.css did not apply to the tiles, so the picture would be blank.");
			const output = join(ROOT, "public", name);
			await page.screenshot({ path: output, type: "jpeg", quality: 90 });
			console.log(`${output}: ${WIDTH}x${HEIGHT}, ${(statSync(output).size / 1024).toFixed(1)} KB`);
		}
	} finally {
		await browser.close();
		rmSync(workDir, { recursive: true, force: true });
	}
}

main().catch((error) => {
	console.error(`\nOG generation failed:\n${error instanceof Error ? error.message : String(error)}`);
	process.exit(1);
});
