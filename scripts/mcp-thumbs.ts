import { createHash } from "node:crypto";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { chromium } from "playwright-core";
import colors from "../src/data/colors.json";

const root = path.resolve(import.meta.dir, "..");
const file = path.join(root, "src/data/thumbs.json");

/** Pixels per gradient. They are smooth, so this small still looks right when stretched. */
const WIDTH = 32;
const HEIGHT = 20;
const SCALE = 6;
const COLUMNS = 20;

/**
 * Keeps `src/data/thumbs.json` in step with the stylesheet: tiny pictures of every gradient that the server shows in the
 * chat. Opens Chrome only when `gradients.css` or the list of gradients changed. With `check`, fails instead.
 */
export async function updateThumbs(check: boolean): Promise<void> {
	const css = await Bun.file(path.join(root, "src/styles/gradients.css")).text();
	const classNames = colors.map(({ className }) => className);
	// The number changes when this script starts to save something else.
	const source = createHash("sha256").update("2").update(css).update(classNames.join("\n")).digest("hex").slice(0, 16);
	const saved = Bun.file(file);
	if ((await saved.exists()) && (await saved.json()).source === source) return;
	if (check) throw new Error("src/data/thumbs.json is out of date. Run `bun run mcp:build` and commit the result.");

	const browser = await chromium.launch({ channel: "chrome" });
	const page = await browser.newPage({ viewport: { width: COLUMNS * WIDTH * SCALE, height: 800 }, colorScheme: "dark" });
	await page.setContent(`<style>${css}</style><style>
		body { margin: 0; background: #09090b; }
		main { display: grid; grid-template-columns: repeat(${COLUMNS}, ${WIDTH * SCALE}px); }
		main > span { height: ${HEIGHT * SCALE}px; overflow: hidden; }
		main > span > div { height: 100%; animation: none !important; border-radius: 0 !important; }
	</style><main>${classNames.map((name) => `<span><div class="${name}"></div></span>`).join("")}</main>`);
	const take = async (background: string) => {
		await page.addStyleTag({ content: `body { background: ${background} !important; }` });
		return (await page.screenshot({ fullPage: true })).toString("base64");
	};
	const onDark = await take("#09090b");
	const onLight = await take("#ffffff");
	const read = (image: string) => page.evaluate(
		async ({ url, width, height, columns, count }) => {
			const image = new Image();
			image.src = url;
			await image.decode();
			const canvas = document.createElement("canvas");
			canvas.width = columns * width;
			canvas.height = Math.ceil(count / columns) * height;
			const context = canvas.getContext("2d", { willReadFrequently: true })!;
			context.imageSmoothingQuality = "high";
			context.drawImage(image, 0, 0, canvas.width, canvas.height);
			const result: number[] = [];
			for (let index = 0; index < count; index++) {
				const { data } = context.getImageData((index % columns) * width, Math.floor(index / columns) * height, width, height);
				data.forEach((value, at) => at % 4 !== 3 && result.push(value));
			}
			return result;
		},
		{
			url: `data:image/png;base64,${image}`,
			width: WIDTH,
			height: HEIGHT,
			columns: COLUMNS,
			count: classNames.length,
		},
	);
	const pixels = await read(onDark);
	const lightPixels = await read(onLight);
	await browser.close();

	/** What is behind these shows through, so nothing can be promised about text on them. */
	const size = WIDTH * HEIGHT * 3;
	const seeThrough = classNames.filter((_, index) =>
		pixels.slice(index * size, (index + 1) * size).some((value, at) => Math.abs(value - lightPixels[index * size + at]) > 16),
	);

	// The difference to the pixel on the left is mostly small numbers, which pack well.
	const packed = Buffer.from(pixels.map((value, at) => value - (at % (WIDTH * 3) < 3 ? 0 : pixels[at - 3])));
	const data = deflateSync(packed, { level: 9 }).toString("base64");
	await Bun.write(file, `${JSON.stringify({ source, width: WIDTH, height: HEIGHT, classNames, seeThrough, data }, null, "\t")}\n`);
	console.log(`src/data/thumbs.json written, ${Math.round(data.length / 1024)} KB of pictures`);
}
