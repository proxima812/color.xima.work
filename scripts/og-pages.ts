/**
 * Link preview pictures, one for every gradient and every ready palette: `public/og/<gradient|palette>/<name>.jpg`.
 * They are committed, because there is no Chrome where the site is built.
 * Usage: `bun run og:pages` makes only the pictures that are missing or out of date and removes those without a page.
 */
import { existsSync, readdirSync } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { SEO_CONFIG } from "../src/config/seo";
import { getGradientOgImage, getPaletteOgImage } from "../src/config/site";
import colors from "../src/data/colors.json";
import { buildCssSnippetMap } from "../src/data/css-snippets";
import { paletteTitle, readyPalettes } from "../src/data/palettes";
import { readableTextColor } from "../src/lib/color";

const root = path.resolve(import.meta.dir, "..");
const publicDir = path.join(root, "public");
/** What each committed picture was made from, so a change shows without opening Chrome. */
const listFile = path.join(root, "scripts/og-pages.json");

const { width: WIDTH, height: HEIGHT } = SEO_CONFIG.ogImageSize;
/** Every plugin install clones the repository, so the pictures stay small: about 5 MB together. */
const MAX_BYTES = 9_500;
/** Fine stripes do not fit the limit; below the lowest quality they would fall apart. */
const QUALITY = { lowest: 36, highest: 82 };
const TABS = 6;

interface Picture {
	/** Address on the site, and the place under `public/`. */
	file: string;
	name: string;
	css: string;
	html: string;
}

const snippets = buildCssSnippetMap(colors.map(({ className }) => className));

const pictures: Picture[] = [
	...colors.map(({ name, className }) => ({
		file: getGradientOgImage(name),
		name,
		css: snippets[className].css,
		html: `<div class="art ${className}"></div>`,
	})),
	...readyPalettes.map(({ name, colors }) => ({
		file: getPaletteOgImage(name),
		name: paletteTitle(name),
		css: "",
		html: `<div class="art bands">${colors
			.map((hex) => `<span style="background:${hex};color:${readableTextColor([hex])}">${hex}</span>`)
			.join("")}</div>`,
	})),
];

const STYLE = `
	* { box-sizing: border-box; margin: 0; }
	body { width: ${WIDTH}px; height: ${HEIGHT}px; padding: 32px 32px 0; overflow: hidden; background: #09090b; color: #fafafa; font-family: system-ui, sans-serif; }
	.art { height: 478px; border-radius: 24px; animation: none !important; }
	.bands { display: flex; overflow: hidden; }
	.bands span { flex: 1; display: flex; align-items: end; padding: 28px; font-size: 30px; font-weight: 600; }
	footer { display: flex; height: 120px; align-items: center; justify-content: space-between; gap: 40px; padding: 0 8px; white-space: nowrap; }
	b { font-size: 48px; font-weight: 600; letter-spacing: -0.025em; }
	i { font-style: normal; font-size: 26px; font-weight: 500; color: #a1a1aa; }
`;

const page = ({ name, css, html }: Picture) =>
	`<!doctype html><style>${css}</style><style>${STYLE}</style>${html}<footer><b>${name}</b><i>color.xima</i></footer>`;

const fingerprint = (picture: Picture) => new Bun.CryptoHasher("sha256").update(page(picture)).digest("hex").slice(0, 12);

type List = Record<string, string>;

/** `make` needs a new picture, `remove` belongs to no page any more. */
export async function compareOgPages(): Promise<{ make: string[]; remove: string[] }> {
	const saved: List = existsSync(listFile) ? await Bun.file(listFile).json() : {};
	const known = new Set(pictures.map(({ file }) => file));
	const there = ["gradient", "palette"].flatMap((folder) => {
		const directory = path.join(publicDir, "og", folder);
		return existsSync(directory) ? readdirSync(directory).filter((name) => name.endsWith(".jpg")).map((name) => `/og/${folder}/${name}`) : [];
	});
	const existing = new Set(there);
	return {
		make: pictures.filter((picture) => !existing.has(picture.file) || saved[picture.file] !== fingerprint(picture)).map(({ file }) => file),
		remove: there.filter((file) => !known.has(file)),
	};
}

/** The best quality that fits the limit, or the lowest one when none does. */
async function compress(png: Uint8Array): Promise<Buffer> {
	const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
	const encode = (quality: number) =>
		sharp(data, { raw: info }).jpeg({ quality, mozjpeg: true }).toBuffer();
	let { lowest, highest } = QUALITY;
	let best = await encode(lowest);
	while (best.length <= MAX_BYTES && highest - lowest > 2) {
		const middle = Math.ceil((lowest + highest) / 2);
		const result = await encode(middle);
		if (result.length <= MAX_BYTES) [best, lowest] = [result, middle];
		else highest = middle;
	}
	return best;
}

async function makePictures(files: readonly string[]): Promise<void> {
	const waiting = pictures.filter(({ file }) => files.includes(file));
	const browser = await chromium.launch({ channel: "chrome" });
	try {
		await Promise.all(
			Array.from({ length: Math.min(TABS, waiting.length) }, async () => {
				const tab = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, colorScheme: "dark" });
				for (let picture = waiting.pop(); picture; picture = waiting.pop()) {
					await tab.setContent(page(picture));
					// A long name gets smaller letters instead of a cut.
					const drawn = await tab.evaluate(() => {
						const title = document.querySelector("b")!;
						const footer = document.querySelector("footer")!;
						for (let size = 48; footer.scrollWidth > footer.clientWidth && size > 24; size -= 2) title.style.fontSize = `${size}px`;
						const art = document.querySelector(".art")!;
						const { backgroundImage, backgroundColor } = getComputedStyle(art);
						return art.childElementCount > 0 || backgroundImage !== "none" || backgroundColor !== "rgba(0, 0, 0, 0)";
					});
					if (!drawn) throw new Error(`${picture.name} has no rule in src/styles/gradients.css, so its picture would be empty.`);
					const target = path.join(publicDir, picture.file);
					await mkdir(path.dirname(target), { recursive: true });
					await Bun.write(target, await compress(await tab.screenshot()));
				}
			}),
		);
	} finally {
		await browser.close();
	}
}

if (import.meta.main) {
	const { make, remove } = await compareOgPages();
	await makePictures(make);
	await Promise.all(remove.map((file) => unlink(path.join(publicDir, file))));
	await Bun.write(listFile, `${JSON.stringify(Object.fromEntries(pictures.map((picture) => [picture.file, fingerprint(picture)])), null, "\t")}\n`);
	console.log(`Link preview pictures: ${make.length} made, ${remove.length} removed, ${pictures.length} in all.`);
}
