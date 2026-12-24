/**
 * Generates the single static social preview image used site-wide.
 *
 * Output: public/og-default.jpg (1200x630, JPEG q90)
 * Run with: bun run og
 *
 * The image is rendered by your installed Chrome against the real
 * `src/styles/gradients.css`, so the gradient tiles are the ones shipped by the site. Two tiles show
 * ready palettes from `src/data/palettes.ts`.
 */

import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GRADIENTS_CSS = join(ROOT, "src", "styles", "gradients.css");
const PALETTES = join(ROOT, "src", "data", "palettes.ts");
const OUTPUT = join(ROOT, "public", "og-default.jpg");

const WIDTH = 1200;
const HEIGHT = 630;

/** Gradient utility classes used for the preview tiles. Validated against gradients.css below. */
const TILE_CLASSES = [
	"radial-glow-fuchsia-nova",
	"radial-conic-aurora-wheel",
	"radial-multi-stop-orange-pop",
	"radial-glow-aurora-cyan",
	"radial-mesh-amethyst-cloud",
	"radial-multi-stop-rainbow-soft",
	"radial-mesh-ruby-dusk",
	"radial-glow-violet-pulse",
];

/** Palettes from src/data/palettes.ts, shown as color bands in the first and third tile. */
const TILE_PALETTES = { 0: "blueprint", 2: "tomato-basil" };

const WORDMARK = "color.xima";
const TAGLINE = "Color palettes, gradients and themes to copy";

function paletteColors(name) {
	const entry = new RegExp(`"${name}", "([0-9a-f ]+)"`).exec(readFileSync(PALETTES, "utf8"));
	if (!entry) throw new Error(`Palette ${name} is missing from src/data/palettes.ts`);
	return entry[1].split(" ").map((hex) => `#${hex}`);
}

function buildHtml(cssHref) {
	const tiles = TILE_CLASSES.map((className) => `<div class="tile ${className}"></div>`);
	for (const [index, name] of Object.entries(TILE_PALETTES)) {
		const bands = paletteColors(name).map((color) => `<div style="flex:1;background:${color}"></div>`).join("");
		tiles.splice(Number(index), 0, `<div class="tile" style="display:flex;flex-direction:column;overflow:hidden">${bands}</div>`);
	}

	return `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<link rel="stylesheet" href="${cssHref}" />
		<style>
			*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
			html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
			body {
				background: #09090b;
				font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", "Helvetica Neue", Arial, sans-serif;
				-webkit-font-smoothing: antialiased;
			}
			.stage { position: relative; width: ${WIDTH}px; height: ${HEIGHT}px; background: #09090b; }
			.grid {
				position: absolute;
				inset: 0;
				display: grid;
				grid-template-columns: repeat(5, 1fr);
				grid-template-rows: 1.12fr 0.88fr;
				gap: 16px;
				padding: 26px;
			}
			.tile { border-radius: 24px; }
			/* Darkens the bottom-left corner for the wordmark while the tiles on the
			   right stay colorful, so the image still reads as a gradient gallery. */
			.scrim {
				position: absolute;
				inset: 0;
				background:
					radial-gradient(
						135% 110% at 4% 112%,
						rgba(9, 9, 11, 0.98) 0%,
						rgba(9, 9, 11, 0.94) 38%,
						rgba(9, 9, 11, 0.6) 60%,
						rgba(9, 9, 11, 0.1) 80%,
						rgba(9, 9, 11, 0) 94%
					),
					linear-gradient(
						180deg,
						rgba(9, 9, 11, 0) 58%,
						rgba(9, 9, 11, 0.1) 80%,
						rgba(9, 9, 11, 0.2) 100%
					);
			}
			.copy { position: absolute; left: 62px; bottom: 56px; }
			.wordmark {
				font-size: 106px;
				font-weight: 800;
				line-height: 1;
				letter-spacing: -0.045em;
				color: #fafafa;
			}
			.tagline {
				margin-top: 20px;
				font-size: 29px;
				font-weight: 500;
				line-height: 1.2;
				letter-spacing: -0.01em;
				color: #b6b6bf;
			}
		</style>
	</head>
	<body>
		<div class="stage">
			<div class="grid">${tiles.join("")}</div>
			<div class="scrim"></div>
			<div class="copy">
				<div class="wordmark">${WORDMARK}</div>
				<div class="tagline">${TAGLINE}</div>
			</div>
		</div>
	</body>
</html>`;
}

async function main() {
	if (!existsSync(GRADIENTS_CSS)) {
		throw new Error(`Gradient stylesheet not found at ${GRADIENTS_CSS}`);
	}

	const css = readFileSync(GRADIENTS_CSS, "utf8");
	const missing = TILE_CLASSES.filter((className) => !new RegExp(`\\.${className}\\s*\\{`).test(css));
	if (missing.length > 0) {
		throw new Error(`These gradient classes are missing from gradients.css: ${missing.join(", ")}`);
	}

	const workDir = join(tmpdir(), `color-xima-og-${process.pid}`);
	mkdirSync(workDir, { recursive: true });
	const htmlPath = join(workDir, "og.html");
	writeFileSync(htmlPath, buildHtml(pathToFileURL(GRADIENTS_CSS).href), "utf8");

	const browser = await chromium.launch({ channel: "chrome" });
	try {
		const page = await browser.newPage({
			viewport: { width: WIDTH, height: HEIGHT },
			deviceScaleFactor: 1,
		});
		await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
		await page.evaluate(() => document.fonts.ready);

		const painted = await page.evaluate(() => {
			const tile = document.querySelector(".tile[class*=radial]");
			return tile ? getComputedStyle(tile).backgroundImage : "none";
		});
		if (!painted || painted === "none") {
			throw new Error("gradients.css did not apply to the tiles - the rendered image would be blank.");
		}

		mkdirSync(dirname(OUTPUT), { recursive: true });
		await page.screenshot({
			path: OUTPUT,
			type: "jpeg",
			quality: 90,
			clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
		});
	} finally {
		await browser.close();
		rmSync(workDir, { recursive: true, force: true });
	}

	const bytes = statSync(OUTPUT).size;
	console.log(`OG image written: ${OUTPUT}`);
	console.log(`Size: ${WIDTH}x${HEIGHT}, ${(bytes / 1024).toFixed(1)} KB`);
}

main().catch((error) => {
	console.error(`\nOG generation failed:\n${error instanceof Error ? error.message : String(error)}`);
	process.exit(1);
});
