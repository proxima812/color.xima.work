import { McpServer } from "@modelcontextprotocol/server";
import { picks } from "@/data/picks";
import { tagOrder } from "@/data/tags";
import {
	bestTextColor,
	CODE_FORMATS,
	contrastLevel,
	contrastRatio,
	createPalette,
	createRandom,
	createScale,
	encodePalette,
	ensureContrast,
	evenStops,
	formatBackground,
	formatHsl,
	formatOklch,
	formatRatio,
	formatRgb,
	formatTokens,
	GRADIENT_SPACES,
	GRADIENT_TYPES,
	gradientStyle,
	HARMONIES,
	MAX_PALETTE_SIZE,
	meshStyle,
	MIN_PALETTE_SIZE,
	nearestColorName,
	paletteTokens,
	randomPalette,
	requireColor,
	rgbToHex,
	scatterMeshPoints,
	slugifyTokenName,
	TOKEN_FORMATS,
	type CodeFormat,
	type TokenFormat,
} from "@/lib/color";
import * as z from "zod/v4";
import packageJson from "../package.json" with { type: "json" };
import { catalog, getGradient, listCollections, searchCatalog, SITE_URL, type CatalogGradient } from "./catalog";

const GRADIENT_FORMATS = ["css", "tailwind", "react", "scss", "swiftui", "flutter"] as const;
type GradientFormat = (typeof GRADIENT_FORMATS)[number];

const INSTRUCTIONS = `color.xima gives you ${catalog.length} hand-made CSS gradients.
Find one with search_gradients (by words, by colors, or both), then get its code with get_gradient.
Paste the returned code as is; it is the exact CSS shown on ${SITE_URL}.
For colors, generate_palette makes a palette from a brand color or from nothing, create_scale makes a 50-950 scale, and create_gradient turns any colors into a gradient.
Run check_contrast on text and background pairs before you ship them.
Show people the preview links, so they can see the colors and edit them in the browser.`;

function text(...parts: string[]) {
	return { content: [{ type: "text" as const, text: parts.join("\n\n") }] };
}

function codeBlock(language: string, code: string): string {
	return `\`\`\`${language}\n${code}\n\`\`\``;
}

function summarize(item: CatalogGradient): string {
	const lines = [
		`${item.name} (${item.tag})`,
		`  colors: ${item.colors.join(" ")}`,
		...(item.picks.length ? [`  good for: ${item.picks.join(", ")}`] : []),
		`  preview: ${item.url}`,
	];
	return lines.join("\n");
}

const TOKEN_LANGUAGES: Record<TokenFormat, string> = { css: "css", tailwind: "css", scss: "scss", json: "json" };
const CODE_LANGUAGES: Record<CodeFormat, string> = { css: "css", tailwind: "html", react: "js" };

const colorInput = z.string().describe("Hex, rgb(), hsl(), oklch() or a CSS color name");
const notationInput = z.enum(["hex", "oklch"]).default("hex").describe("How color values are written");
const seedInput = z.number().int().min(0).optional().describe("Same seed, same result. Leave out for a new one each time");

const newSeed = () => Math.floor(Math.random() * 1_000_000);
const toHexStrict = (color: string) => rgbToHex(requireColor(color));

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
		{ name: "color-xima", title: "color.xima", version: packageJson.version, websiteUrl: SITE_URL },
		{ instructions: INSTRUCTIONS },
	);

	server.registerTool(
		"search_gradients",
		{
			title: "Search gradients",
			description:
				"Find ready-made CSS gradients by words, by colors, or both. Returns names, colors and preview links; call get_gradient for the code.",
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
			const found = searchCatalog(input);
			if (found.length === 0) {
				return text("Nothing matches. Drop the tag or tone, try a color instead of words, or call list_collections.");
			}
			return text(...found.map(summarize));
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
		"generate_palette",
		{
			title: "Generate a color palette",
			description:
				"Create a palette that runs from a dark ink color to a light background color. Give a base color to build around it, or nothing for a random palette. Returns hex values, tokens and a link to edit it in the browser.",
			inputSchema: z.object({
				base: colorInput.optional().describe("Brand or starting color; it stays in the palette unchanged"),
				harmony: z.enum(HARMONIES).optional().describe("Defaults to analogous with a base, random without"),
				size: z.number().int().min(MIN_PALETTE_SIZE).max(MAX_PALETTE_SIZE).default(5),
				seed: seedInput,
				name: z.string().default("palette").describe("Token prefix, for example brand"),
				format: z.enum(TOKEN_FORMATS).default("css"),
				notation: notationInput,
			}),
			annotations: readOnly,
		},
		({ base, harmony, size, seed = newSeed(), name, format, notation }) => {
			const colors = base
				? createPalette(base, harmony, size)
				: randomPalette({ size, harmony, random: createRandom(seed) });
			const lines = colors.map((hex) => `${hex}  near ${nearestColorName(hex)}, text on it: ${bestTextColor(hex)}`);
			return text(
				lines.join("\n"),
				codeBlock(TOKEN_LANGUAGES[format], formatTokens(paletteTokens(colors, name), format, { notation })),
				`Edit in the browser: ${SITE_URL}/generator/palette/?colors=${encodePalette(colors)}`,
				...(base ? [] : [`Seed: ${seed}. Pass it again to get this palette back.`]),
			);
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
				format: z.enum(TOKEN_FORMATS).default("tailwind"),
				notation: notationInput,
			}),
			annotations: readOnly,
		},
		({ color, name, format, notation }) => {
			const scale = createScale(color);
			const prefix = slugifyTokenName(name);
			const tokens = scale.map(({ step, hex }) => ({ name: `${prefix}-${step}`, hex }));
			const base = scale.find((entry) => entry.base);
			return text(
				codeBlock(TOKEN_LANGUAGES[format], formatTokens(tokens, format, { notation })),
				`Your color is ${prefix}-${base?.step}.`,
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
		({ foreground, background, target }) => {
			const ratio = contrastRatio(foreground, background);
			const summary = `${toHexStrict(foreground)} on ${toHexStrict(background)}: ${formatRatio(ratio)}, WCAG ${contrastLevel(ratio)}.`;
			if (ratio >= target) return text(`${summary} Passes ${target}:1.`);
			const fixed = ensureContrast(foreground, background, target);
			const reached = contrastRatio(fixed, background);
			return text(
				`${summary} Below ${target}:1.`,
				reached >= target
					? `Closest text color that passes: ${fixed} (${formatRatio(reached)}).`
					: `No text color reaches ${target}:1 on this background. The best is ${fixed} (${formatRatio(reached)}); change the background instead.`,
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
				const style = meshStyle({ points, base: background ?? colors[0], spread: 60 });
				return text(
					codeBlock(CODE_LANGUAGES[format], formatBackground(style, format, className)),
					`Seed: ${seed}. Another seed moves the blobs.`,
				);
			}
			const style = gradientStyle({ type, angle, space, x: 50, y: 50, stops: evenStops(colors) });
			return text(codeBlock(CODE_LANGUAGES[format], formatBackground(style, format, className)));
		},
	);

	return server;
}
