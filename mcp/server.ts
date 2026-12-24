import { McpServer } from "@modelcontextprotocol/server";
import { paletteMoods, paletteTitle, searchPalettes } from "@/data/palettes";
import { picks } from "@/data/picks";
import { tagOrder } from "@/data/tags";
import {
	adjustPalette,
	alphaOf,
	bestTextColor,
	blend,
	CODE_FORMATS,
	contrastLevel,
	contrastRatio,
	createPalette,
	createRandom,
	createScale,
	createTheme,
	DEFAULT_RADIUS,
	encodeGradient,
	confusedPairs,
	encodeMesh,
	encodePalette,
	ensureContrast,
	evenStops,
	formatBackground,
	formatHsl,
	formatOklch,
	formatRatio,
	formatRgb,
	formatTheme,
	formatTokens,
	GRADIENT_SPACES,
	GRADIENT_TYPES,
	gradientStyle,
	HARMONIES,
	MAX_PALETTE_SIZE,
	meshStyle,
	MIN_PALETTE_SIZE,
	nearestColorName,
	NEUTRALS,
	paletteTokens,
	pickBrand,
	randomPalette,
	requireColor,
	rgbToHex,
	scatterMeshPoints,
	toHex,
	shadcnItem,
	slugifyTokenName,
	THEME_FORMATS,
	TOKEN_FORMATS,
	VISION_TYPES,
	type CodeFormat,
	type Neutral,
	type Theme,
	type TokenFormat,
} from "@/lib/color";
import { createStarterSite, STARTER_APPEARANCES, starterBackground } from "@/lib/starter-site";
import * as z from "zod/v4";
import { version } from "../package.json" with { type: "json" };
import { gradientPicture, palettePicture } from "./picture";
import { catalog, getGradient, listCollections, searchCatalog, SITE_URL, type CatalogGradient } from "./catalog";

const GRADIENT_FORMATS = ["css", "tailwind", "react", "scss", "swiftui", "flutter"] as const;
type GradientFormat = (typeof GRADIENT_FORMATS)[number];

const INSTRUCTIONS = `color.xima gives you ${catalog.length} hand-made CSS gradients.
Find one with search_gradients (by words, by colors, or both), then get its code with get_gradient.
Paste the returned code as is; it is the exact CSS shown on ${SITE_URL}.
For colors, search_palettes finds a hand-picked palette for a business or a mood, generate_palette makes a palette from a brand color or from nothing, adjust_palette makes one lighter, calmer or warmer when the person asks for a change, create_scale makes a 50-950 scale, and create_gradient turns any colors into a gradient.
To build a site: create_theme gives light and dark design tokens from a brand color or a chosen palette (shadcn/ui names), and create_starter_site gives a complete HTML page in that theme. Save it, open it, then edit it with the person.
Run check_contrast on text and background pairs before you ship them.
Palettes and found gradients come with a picture, numbered like the list. Gradients in it are small and soft; the page behind the link shows them exactly. If the app does not show it to the person, the preview links do.
Show people the preview links, so they can see the colors and edit them in the browser.`;

function text(...parts: string[]) {
	return { content: [{ type: "text" as const, text: parts.join("\n\n") }] };
}

/** The same answer with the colors as a picture. Apps that cannot show one still have the text. */
function withPicture(picture: Uint8Array, ...parts: string[]) {
	const data = Buffer.from(picture).toString("base64");
	return { content: [...text(...parts).content, { type: "image" as const, data, mimeType: "image/png" }] };
}

function codeBlock(language: string, code: string): string {
	return `\`\`\`${language}\n${code}\n\`\`\``;
}

function summarize(item: CatalogGradient): string {
	const lines = [
		`${item.name} (${item.tag})`,
		`  colors: ${item.colors.join(" ")}`,
		...(item.picks.length ? [`  good for: ${item.picks.join(", ")}`] : []),
		...(item.textOn ? [`  text on it: ${item.textOn}`] : []),
		`  preview: ${item.url}`,
	];
	return lines.join("\n");
}

const TOKEN_LANGUAGES: Record<TokenFormat, string> = { css: "css", tailwind: "css", scss: "scss", json: "json", figma: "json" };
const CODE_LANGUAGES: Record<CodeFormat, string> = { css: "css", tailwind: "html", react: "js" };

const colorInput = z.string().describe("Hex, rgb(), hsl(), oklch() or a CSS color name");
const notationInput = z.enum(["hex", "oklch"]).default("hex").describe("How color values are written");
const seedInput = z.number().int().min(0).optional().describe("Same seed, same result. Leave out for a new one each time");

const paletteNameInput = z.string().default("palette").describe("Token prefix, for example brand");
const tokenFormatInput = z
	.enum(TOKEN_FORMATS)
	.default("css")
	.describe("figma is a JSON file to import into Figma variables");

const radiusInput = z.number().min(0).max(2).default(DEFAULT_RADIUS).describe("Corner radius in rem: 0 is square, 1 is very round");

const newSeed = () => Math.floor(Math.random() * 1_000_000);
const toHexStrict = (color: string) => rgbToHex(requireColor(color));

/** What every tool that makes a palette says about it. */
function describePalette(colors: string[], name: string, format: TokenFormat, notation: "hex" | "oklch"): string[] {
	const merging = VISION_TYPES.flatMap((type) => confusedPairs(colors, type).map(([a, b]) => `${a} and ${b} (${type})`));
	return [
		colors.map((hex) => `${hex}  near ${nearestColorName(hex)}, text on it: ${bestTextColor(hex)}`).join("\n"),
		codeBlock(TOKEN_LANGUAGES[format], formatTokens(paletteTokens(colors, name), format, { notation })),
		`Edit in the browser: ${SITE_URL}/generator/palette/?colors=${encodePalette(colors)}`,
		...(merging.length
			? [`Hard to tell apart with color blindness, so add a label or icon: ${merging.join(", ")}.`]
			: []),
	];
}

const brandInput = colorInput
	.optional()
	.describe("Main color for buttons. Stays exact unless it would disappear on the page. Can be left out when there is a palette");
const paletteInput = z
	.array(colorInput)
	.min(MIN_PALETTE_SIZE)
	.max(MAX_PALETTE_SIZE)
	.optional()
	.describe("The palette the person chose. Its lightest color becomes the page, its darkest the text, the rest accents");

function themeFrom(brand: string | undefined, palette: string[] | undefined, neutral: Neutral): Theme {
	const main = brand ?? (palette && pickBrand(palette));
	if (!main) throw new Error("Give a brand color, a palette, or both.");
	return createTheme(main, neutral, palette);
}

const LANGUAGES: Record<GradientFormat, string> = {
	css: "css",
	tailwind: "html",
	react: "js",
	scss: "scss",
	swiftui: "swift",
	flutter: "dart",
};

function gradientCode(item: CatalogGradient, format: GradientFormat): string {
	if (format === "swiftui" || format === "flutter") {
		const native = item.snippets[format];
		if (!native.available) throw new Error(`${item.name}: ${native.reason} Use css instead, or pick a linear gradient.`);
		return native.code;
	}
	return item.snippets[format];
}

const readOnly = { readOnlyHint: true, openWorldHint: false };

/** Everything the server offers. A fresh instance per connection, no shared state. */
export function createServer(): McpServer {
	const server = new McpServer(
		{ name: "color-xima", title: "color.xima", version, websiteUrl: SITE_URL },
		{ instructions: INSTRUCTIONS },
	);

	server.registerTool(
		"search_gradients",
		{
			title: "Search gradients",
			description:
				"Find ready-made CSS gradients by words, by colors, or both. Returns names, colors and preview links; call get_gradient for the code. If none shows the wanted colors together, make one with create_gradient.",
			inputSchema: z.object({
				query: z
					.string()
					.optional()
					.describe('Mood, material, color or use case, for example "purple aurora", "dark hero", "buttons"'),
				colors: z
					.array(z.string())
					.max(5)
					.optional()
					.describe('Colors the gradient should contain, for example ["#7c3aed", "cyan"]'),
				tag: z.enum(tagOrder).optional().describe("Limit to one family; see list_collections"),
				tone: z.enum(["light", "dark"]).optional().describe("Only light or only dark gradients"),
				limit: z.number().int().min(1).max(30).default(8),
			}),
			annotations: readOnly,
		},
		(input) => {
			let found = searchCatalog(input);
			// The family was found even if the word was not, so it is still worth showing.
			const wholeFamily = found.length === 0 && Boolean(input.tag && input.query);
			if (wholeFamily) found = searchCatalog({ ...input, query: undefined });
			if (found.length === 0) {
				return text("Nothing matches. Search words are in English. Drop the tag or tone, try a color instead of words, or call list_collections.");
			}
			return withPicture(
				gradientPicture(found.map(({ className }) => className)),
				...(wholeFamily ? [`No ${input.tag} gradient matches "${input.query}". These are others of that family.`] : []),
				...found.map((item, index) => `${found.length > 1 ? `${index + 1}. ` : ""}${summarize(item)}`),
			);
		},
	);

	server.registerTool(
		"get_gradient",
		{
			title: "Get gradient code",
			description:
				"Get copy-ready code for one gradient in CSS, Tailwind CSS v4, React style object, SCSS, SwiftUI or Flutter.",
			inputSchema: z.object({
				name: z.string().describe('Gradient name from search_gradients, for example "glow-siri-halo"'),
				format: z.enum(GRADIENT_FORMATS).default("css"),
			}),
			annotations: readOnly,
		},
		({ name, format }) => {
			const item = getGradient(name);
			return text(summarize(item), codeBlock(LANGUAGES[format], gradientCode(item, format)));
		},
	);

	server.registerTool(
		"list_collections",
		{
			title: "List gradient collections",
			description: "List the gradient families (tags) and the hand-made picks grouped by use case.",
			annotations: readOnly,
		},
		() =>
			text(
				`Families, use as tag in search_gradients:\n${listCollections()
					.map(({ tag, count, example }) => `- ${tag}: ${count}, for example ${example}`)
					.join("\n")}`,
				`Picks by use case:\n${picks
					.map(
						(pick) =>
							`- ${pick.title}: ${pick.description}\n  ${pick.classNames.map((name) => getGradient(name).name).join(", ")}`,
					)
					.join("\n")}`,
			),
	);

	server.registerTool(
		"search_palettes",
		{
			title: "Search ready palettes",
			description:
				"Find hand-picked five-color palettes by business, mood or color. Each runs from a text color to a page background. Returns hex values and a link to edit it in the browser; use generate_palette for a new one.",
			inputSchema: z.object({
				query: z.string().optional().describe('Business, mood or color in English, for example "bakery", "dark luxury", "ocean"'),
				mood: z.enum(paletteMoods).optional(),
				colors: z.array(z.string()).max(5).optional().describe("Colors the palette should contain"),
				limit: z.number().int().min(1).max(20).default(5),
			}),
			annotations: readOnly,
		},
		({ limit, ...search }) => {
			const found = searchPalettes(search).slice(0, limit);
			if (found.length === 0) {
				return text("No ready palette matches. Search words are in English. Try another word or a mood, or make one with generate_palette.");
			}
			return withPicture(
				palettePicture(found.map(({ colors }) => colors)),
				...found.map(({ name, tag, picks, colors }, index) =>
					[
						`${found.length > 1 ? `${index + 1}. ` : ""}${paletteTitle(name)} (${tag})`,
						`  colors: ${colors.join(" ")}`,
						`  good for: ${picks.join(", ")}`,
						`  edit: ${SITE_URL}/generator/palette/?colors=${encodePalette(colors)}`,
					].join("\n"),
				),
			);
		},
	);

	server.registerTool(
		"generate_palette",
		{
			title: "Generate a color palette",
			description:
				"Create a palette that runs from a dark ink color to a light background color. Give a base color to build around it, or nothing for a random palette. Returns hex values, tokens and a link to edit it in the browser. Ask for several options when the person has not decided yet.",
			inputSchema: z.object({
				base: colorInput.optional().describe("Brand or starting color; it stays in the palette unchanged"),
				harmony: z.enum(HARMONIES).optional().describe("Defaults to analogous with a base, random without"),
				size: z.number().int().min(MIN_PALETTE_SIZE).max(MAX_PALETTE_SIZE).default(5),
				options: z
					.number()
					.int()
					.min(1)
					.max(HARMONIES.length)
					.default(1)
					.describe("How many palettes to choose from. With a base color each one uses another harmony. Several come without tokens"),
				seed: seedInput,
				name: paletteNameInput,
				format: tokenFormatInput,
				notation: notationInput,
			}),
			annotations: readOnly,
		},
		({ base, harmony, size, options, seed = newSeed(), name, format, notation }) => {
			if (base && !toHex(base)) {
				throw new Error(
					`"${base}" is not a color. Pass a color code or a CSS color name as base. For a mood, a thing or a business use search_palettes, for example with query "${base}".`,
				);
			}
			if (options > 1) {
				const harmonies = [...new Set([...(harmony ? [harmony] : []), ...HARMONIES])].slice(0, options);
				const all = harmonies.map((kind, index) =>
					base
						? { colors: createPalette(base, kind, size), again: `harmony: ${kind}` }
						: { colors: randomPalette({ size, harmony, random: createRandom(seed + index) }), again: `seed: ${seed + index}` },
				);
				// A grey has no hue to build a harmony on, so its options can be equal.
				const different = all.filter(({ colors }, index) => all.findIndex((other) => `${other.colors}` === `${colors}`) === index);
				return withPicture(
					palettePicture(different.map(({ colors }) => colors)),
					...different.map(
						({ colors, again }, index) =>
							`${index + 1}. ${colors.join(" ")}\n  ${again}\n  edit: ${SITE_URL}/generator/palette/?colors=${encodePalette(colors)}`,
					),
					`For tokens of the chosen one, call again with its ${base ? "harmony" : "seed"} and without options.`,
				);
			}
			const colors = base
				? createPalette(base, harmony, size)
				: randomPalette({ size, harmony, random: createRandom(seed) });
			return withPicture(
				palettePicture([colors]),
				...describePalette(colors, name, format, notation),
				...(base ? [] : [`Seed: ${seed}. Pass it again to get this palette back.`]),
			);
		},
	);

	const amountInput = z.number().min(-100).max(100).default(0);

	server.registerTool(
		"adjust_palette",
		{
			title: "Adjust a palette",
			description:
				"Change a whole palette at once when the person likes it but wants it lighter, darker, more vivid, calmer, warmer, cooler, or in another hue. 20 is a visible change, 50 a strong one. Returns the new colors and a link to edit them in the browser.",
			inputSchema: z.object({
				colors: z.array(colorInput).min(MIN_PALETTE_SIZE).max(MAX_PALETTE_SIZE).describe("The palette as it is now"),
				keep: z.array(colorInput).default([]).describe("Colors from the palette that must not change, for example the brand color"),
				lightness: amountInput.describe("-100 darker, 100 lighter"),
				vividness: amountInput.describe("-100 gray, 100 twice as vivid"),
				warmth: amountInput.describe("-100 cooler (blue), 100 warmer (orange)"),
				hue: z.number().min(-180).max(180).default(0).describe("Degrees around the color wheel"),
				name: paletteNameInput,
				format: tokenFormatInput,
				notation: notationInput,
			}),
			annotations: readOnly,
		},
		({ colors, keep, lightness, vividness, warmth, hue, name, format, notation }) => {
			const before = colors.map(toHexStrict);
			const kept = keep.map(toHexStrict);
			const missing = kept.find((color) => !before.includes(color));
			if (missing) throw new Error(`${missing} is not in the palette, so it cannot be kept. The palette is ${before.join(" ")}.`);
			if (!lightness && !vividness && !warmth && !hue) {
				throw new Error("Nothing to change. Set lightness, vividness, warmth or hue.");
			}
			const shift = { lightness: lightness / 100, vividness: vividness / 100, warmth: warmth / 100, hue: hue / 180 };
			const after = adjustPalette(before, shift).map((color, index) => (kept.includes(before[index]) ? before[index] : color));
			return withPicture(palettePicture([before, after]), `1. Before: ${before.join(" ")}\n2. After:  ${after.join(" ")}`, ...describePalette(after, name, format, notation));
		},
	);

	server.registerTool(
		"create_scale",
		{
			title: "Create a 50-950 color scale",
			description:
				"Turn one color into an 11-step Tailwind-style scale. The color itself stays unchanged on its closest step.",
			inputSchema: z.object({
				color: colorInput,
				name: z.string().default("brand").describe("Token name, for example brand gives brand-500"),
				format: z.enum(TOKEN_FORMATS).default("tailwind").describe("figma is a JSON file to import into Figma variables"),
				notation: notationInput,
			}),
			annotations: readOnly,
		},
		({ color, name, format, notation }) => {
			const scale = createScale(color);
			const prefix = slugifyTokenName(name);
			const tokens = scale.map(({ step, hex }) => ({ name: `${prefix}-${step}`, hex }));
			const base = scale.find((entry) => entry.base);
			return withPicture(
				palettePicture([scale.map(({ hex }) => hex)]),
				codeBlock(TOKEN_LANGUAGES[format], formatTokens(tokens, format, { notation })),
				`Your color is ${prefix}-${base?.step}.`,
				`See it in light and dark: ${SITE_URL}/generator/scale/?color=${toHexStrict(color).slice(1)}${prefix === "brand" ? "" : `&name=${prefix}`}`,
			);
		},
	);

	server.registerTool(
		"check_contrast",
		{
			title: "Check text contrast",
			description:
				"WCAG contrast between a text color and a background. When it is too low, suggests the closest text color that passes.",
			inputSchema: z.object({
				foreground: colorInput.describe("Text or icon color"),
				background: colorInput,
				target: z
					.number()
					.min(1)
					.max(21)
					.default(4.5)
					.describe("4.5 for body text, 3 for large text and icons, 7 for AAA"),
			}),
			annotations: readOnly,
		},
		({ foreground: written, background, target }) => {
			if (alphaOf(background) < 1) {
				throw new Error(`${background} is see-through, so its contrast depends on what is behind it. Give the solid color people see.`);
			}
			// Text such as rgb(255 255 255 / 60%) is as dim as it looks on this background.
			const opacity = alphaOf(written);
			const foreground = opacity < 1 ? blend(written, background, opacity) : written;
			const ratio = contrastRatio(foreground, background);
			const summary = `${opacity < 1 ? `${written} looks like ${foreground} here. ` : ""}${toHexStrict(foreground)} on ${toHexStrict(background)}: ${formatRatio(ratio)}, WCAG ${contrastLevel(ratio)}.`;
			const link = `See it with sample text: ${SITE_URL}/generator/contrast/?text=${toHexStrict(foreground).slice(1)}&background=${toHexStrict(background).slice(1)}`;
			if (ratio >= target) return text(`${summary} Passes ${target}:1.`, link);
			const fixed = ensureContrast(foreground, background, target);
			const reached = contrastRatio(fixed, background);
			return text(
				`${summary} Below ${target}:1.`,
				reached >= target
					? `Closest text color that passes: ${fixed} (${formatRatio(reached)}).`
					: `No text color reaches ${target}:1 on this background. The best is ${fixed} (${formatRatio(reached)}); change the background instead.`,
				link,
			);
		},
	);

	server.registerTool(
		"convert_color",
		{
			title: "Convert a color",
			description: "One color in hex, rgb, hsl and oklch, with its nearest CSS name and the text color that reads best on it.",
			inputSchema: z.object({ color: colorInput }),
			annotations: readOnly,
		},
		({ color }) =>
			text(
				[
					`hex: ${toHexStrict(color)}`,
					`rgb: ${formatRgb(color)}`,
					`hsl: ${formatHsl(color)}`,
					`oklch: ${formatOklch(color)}`,
					`nearest name: ${nearestColorName(color)}`,
					`text on it: ${bestTextColor(color)}`,
				].join("\n"),
			),
	);

	server.registerTool(
		"create_gradient",
		{
			title: "Create a custom gradient",
			description:
				"Turn 2-10 colors into a linear, radial, conic or mesh gradient. For something ready-made, use search_gradients instead.",
			inputSchema: z.object({
				colors: z.array(colorInput).min(2).max(10).describe("In order, from start to end"),
				type: z.enum([...GRADIENT_TYPES, "mesh"]).default("linear"),
				angle: z.number().min(0).max(360).default(135).describe("Degrees, for linear and conic"),
				space: z
					.enum(GRADIENT_SPACES)
					.default("srgb")
					.describe("Blending space, not used by mesh. oklch avoids a grey middle, but needs a browser from 2023 or later"),
				background: colorInput.optional().describe("Mesh only: the color behind the blobs"),
				seed: seedInput,
				format: z.enum(CODE_FORMATS).default("css"),
				name: z.string().default("gradient").describe("CSS class name"),
			}),
			annotations: readOnly,
		},
		({ colors, type, angle, space, background, seed = newSeed(), format, name }) => {
			const className = slugifyTokenName(name);
			if (type === "mesh") {
				const points = scatterMeshPoints(colors, createRandom(seed));
				const mesh = { points, base: background ?? colors[0], spread: 60 };
				return text(
					codeBlock(CODE_LANGUAGES[format], formatBackground(meshStyle(mesh), format, className)),
					`Seed: ${seed}. Another seed moves the blobs. Edit in the browser: ${SITE_URL}/generator/mesh/?${encodeMesh(mesh)}`,
				);
			}
			const spec = { type, angle, space, x: 50, y: 50, stops: evenStops(colors) };
			return text(
				codeBlock(CODE_LANGUAGES[format], formatBackground(gradientStyle(spec), format, className)),
				`Edit in the browser: ${SITE_URL}/generator/gradient/?${encodeGradient(spec)}`,
			);
		},
	);

	const neutralInput = z
		.enum(NEUTRALS)
		.default("tinted")
		.describe("tinted gives greys a hint of the brand color, gray keeps them pure");

	server.registerTool(
		"create_theme",
		{
			title: "Create a light and dark theme",
			description:
				"Turn one brand color, or a whole palette, into complete design tokens for light and dark mode: background, text, cards, buttons, borders, links, charts. Variable names match shadcn/ui. All text pairs meet WCAG AA.",
			inputSchema: z.object({
				brand: brandInput,
				palette: paletteInput,
				neutral: neutralInput,
				radius: radiusInput,
				format: z
					.enum([...THEME_FORMATS, "shadcn"])
					.default("css")
					.describe(
						"css for plain variables, shadcn for a shadcn/ui project (a file its CLI installs), tailwind to paste into shadcn/ui or Tailwind CSS v4 by hand, json for anything else",
					),
				notation: notationInput,
				dark_mode: z
					.enum(["class", "media"])
					.default("class")
					.describe("class switches with .dark on <html>, media follows the operating system"),
			}),
			annotations: readOnly,
		},
		({ brand, palette, neutral, radius, format, notation, dark_mode }) => {
			const theme = themeFrom(brand, palette, neutral);
			const code =
				format === "shadcn"
					? JSON.stringify(shadcnItem(theme, { notation, radius }), null, 2)
					: formatTheme(theme, format, { notation, darkMode: dark_mode, radius });
			const main = toHexStrict(brand ?? pickBrand(palette!));
			const changed = (["light", "dark"] as const)
				.filter((mode) => theme[mode].primary !== main)
				.map((mode) => ` In ${mode} mode primary is ${theme[mode].primary}, because ${main} would disappear there.`);
			return text(
				codeBlock(format === "json" || format === "shadcn" ? "json" : "css", code),
				...(format === "shadcn"
					? ["Save it as theme.json in the project and run `npx shadcn@latest add ./theme.json`. It replaces the colors in the project's CSS."]
					: []),
				`Use bg-primary with text-primary-foreground for buttons, and --link instead of --primary for text links: it is the brand color adjusted until it reads on the page.${
					changed.join("")
				}`,
				`See it on a sample interface: ${SITE_URL}/generator/theme/?color=${main.slice(1)}${palette ? `&colors=${encodePalette(palette)}` : ""}${neutral === "gray" ? "&neutral=gray" : ""}${radius === DEFAULT_RADIUS ? "" : `&radius=${radius}`}`,
			);
		},
	);

	server.registerTool(
		"create_starter_site",
		{
			title: "Create a starter site",
			description:
				"Get a complete one-file landing page (HTML and CSS, no build step) in a theme made from the brand color or the chosen palette, with a gradient visual. Write real copy for the person's project in the arguments, save the result as index.html, and open it in a browser.",
			inputSchema: z.object({
				name: z.string().min(1).describe("Project name"),
				headline: z.string().min(1).describe("What it does, in one short sentence"),
				tagline: z.string().min(1).describe("One or two sentences that support the headline"),
				brand: brandInput,
				palette: paletteInput,
				action: z.string().min(1).optional().describe("Main button label. It leads to the contact section, or to the steps"),
				features: z
					.array(z.object({ title: z.string().min(1), text: z.string().min(1) }))
					.min(1)
					.max(9)
					.describe("Real features of the project. Do not invent numbers, customers or quotes"),
				steps: z
					.array(z.object({ title: z.string().min(1), text: z.string().min(1) }))
					.max(6)
					.optional()
					.describe("How it works, in order: what the visitor does first, second, third"),
				faq: z
					.array(z.object({ question: z.string().min(1), answer: z.string().min(1) }))
					.max(10)
					.optional()
					.describe("Real questions with answers you know to be true"),
				contact: z
					.object({
						headline: z.string().min(1).describe("For example: Order a cake"),
						text: z.string().min(1),
						action: z.string().min(1).describe("Button label"),
						link: z.string().min(1).describe("Email address, https:// link or tel: number the person gave you"),
					})
					.optional()
					.describe("The last section, and where the main button leads"),
				gradient: z
					.string()
					.optional()
					.describe("Catalog gradient name for the visual. Leave out for a mesh made from the palette or brand color"),
				appearance: z
					.enum(STARTER_APPEARANCES)
					.default("system")
					.describe("system follows the visitor's device. Choose light or dark when the person wants the page to look one way for everyone"),
				neutral: neutralInput,
				radius: radiusInput,
				seed: seedInput,
			}),
			annotations: readOnly,
		},
		({ brand, palette, gradient, neutral, seed = newSeed(), ...copy }) => {
			const theme = themeFrom(brand, palette, neutral);
			const primary = theme.light.primary;
			let heroBackground: string;
			if (gradient) {
				// The rule body without its selector line and closing brace.
				heroBackground = getGradient(gradient)
					.snippets.css.split("\n")
					.slice(1, -1)
					.map((line) => line.trim())
					.join("\n");
			} else {
				heroBackground = starterBackground(primary, palette?.map(toHexStrict) ?? [], seed);
			}
			const html = createStarterSite({ ...copy, theme, heroBackground });
			return text(
				codeBlock("html", html.trimEnd()),
				"Save this as index.html and open it. All colors are CSS variables at the top, so changing the theme means replacing that block with new create_theme output (dark_mode: media)." +
					(copy.appearance === "system" ? "" : ` This page is always ${copy.appearance}, so keep only the ${copy.appearance} values of that output.`),
			);
		},
	);

	server.registerPrompt(
		"build_site",
		{
			title: "Build a site from a color",
			description: "Pick colors together, then get a working page you can keep editing.",
			argsSchema: z.object({
				project: z.string().describe("What the site is about"),
				color: z.string().optional().describe("Brand color, if you have one"),
			}),
		},
		({ project, color }) => ({
			messages: [
				{
					role: "user" as const,
					content: {
						type: "text" as const,
						text: `Help me build a website: ${project}

Work with me step by step, using the color-xima tools:
1. ${
							color
								? `My brand color is ${color}. Call generate_palette with it and options: 4, show me the picture and the links, and let me choose.`
								: "I have no brand color yet. Call search_palettes with words for my project, show me three palettes with their links and one line on the mood of each, and let me choose. If I like none, make new ones with generate_palette. If I like one but want it warmer, lighter or calmer, use adjust_palette."
						}
2. Search the gradients for one that fits those colors and offer me two or three, with links. A mesh made from the brand color is also fine.
3. Call create_starter_site with the palette I chose${color ? `, brand: ${color},` : ""} and copy about my project. Add steps, faq and contact when they fit. Ask me when you do not know a fact or how people should reach me; do not make up customers, numbers or quotes.
4. Save it as index.html, open it, and ask me what to change. Check any new text and background pair with check_contrast.`,
					},
				},
			],
		}),
	);

	return server;
}
