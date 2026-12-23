import colors from "@/data/colors.json";
import { buildCssSnippetMap, type CssSnippetFormats } from "@/data/css-snippets";
import { getDescription } from "@/data/descriptions";
import { extractRuleColors, gradientColorDistance, gradientLightness, hueShare } from "@/data/gradient-colors";
import { picks } from "@/data/picks";
import { getCardTags, tagOrder, type TagId } from "@/data/tags";
import { hexToOklch, requireColor, rgbToHex, toHex } from "@/lib/color";
// Bundled as text, so the published single file needs no stylesheet next to it.
import * as gradientsCssModule from "@/styles/gradients.css" with { type: "text" };

const gradientsCss = (gradientsCssModule as unknown as { default: string }).default;

/** Where preview links point. Set COLOR_XIMA_URL=http://localhost:4321 to open them on a local copy of the site. */
export const SITE_URL = (process.env.COLOR_XIMA_URL || "https://color.xima.work").replace(/\/+$/, "");

export interface CatalogGradient {
	name: string;
	className: string;
	tag: TagId;
	/** Titles of the hand-made picks that include this gradient. */
	picks: string[];
	description: string;
	colors: string[];
	url: string;
	snippets: CssSnippetFormats;
}

const snippets = buildCssSnippetMap(
	colors.map((color) => color.className),
	gradientsCss,
);

export const catalog: CatalogGradient[] = [...colors]
	.sort((a, b) => a.index - b.index)
	.map(({ name, className, index }) => ({
		name,
		className,
		tag: getCardTags(name)[0],
		picks: picks.filter((pick) => pick.classNames.includes(className)).map((pick) => pick.title),
		description: getDescription(name, index),
		colors: extractRuleColors(snippets[className].css),
		url: `${SITE_URL}/gradient/${name}/`,
		snippets: snippets[className],
	}));

const byName = new Map(catalog.flatMap((item) => [[item.name, item], [item.className, item]] as const));

export function getGradient(name: string): CatalogGradient {
	const key = name.trim().toLowerCase().replace(/^\./, "");
	const found = byName.get(key);
	if (found) return found;
	const similar = searchCatalog({ query: key.replace(/-/g, " "), limit: 5 }).map((item) => item.name);
	throw new Error(
		`No gradient is called "${name}".${similar.length ? ` Similar: ${similar.join(", ")}.` : ""} Use search_gradients to find names.`,
	);
}

export interface CatalogSearch {
	query?: string;
	colors?: readonly string[];
	tag?: TagId;
	tone?: "light" | "dark";
	limit?: number;
}

/** Words that say nothing about which gradient fits. */
const STOP_WORDS = new Set("a an and background backgrounds color colors css for gradient gradients in of on or the to with".split(" "));

/** Dark or light by average lightness; the middle belongs to neither. */
function toneOf(item: CatalogGradient): "light" | "dark" | null {
	const lightness = gradientLightness(item.colors);
	if (lightness < 0.5) return "dark";
	return lightness > 0.78 ? "light" : null;
}

/** CSS `purple` is a dull magenta; these are the hues people mean by the everyday words. */
const EVERYDAY_COLORS: Record<string, string> = {
	red: "#ef4444",
	orange: "#f97316",
	yellow: "#facc15",
	gold: "#d4a62a",
	lime: "#84cc16",
	green: "#22c55e",
	emerald: "#10b981",
	teal: "#14b8a6",
	cyan: "#06b6d4",
	blue: "#3b82f6",
	indigo: "#6366f1",
	violet: "#8b5cf6",
	purple: "#9333ea",
	magenta: "#d946ef",
	pink: "#ec4899",
};

function colorScore(item: CatalogGradient, word: string): number {
	const hex = EVERYDAY_COLORS[word] ?? toHex(word);
	if (!hex) return 0;
	const { c, h } = hexToOklch(hex);
	// An exact hex, or a word without a hue such as "white", is compared as a color.
	if (!EVERYDAY_COLORS[word] && (word.startsWith("#") || c < 0.03)) {
		return Math.max(0, 1 - gradientColorDistance(item.colors, [hex]) / 0.2) * 3;
	}
	const share = hueShare(item.colors, h);
	return share < 0.15 ? 0 : share * 3;
}

/** "button" finds "Buttons & badges", and "metals" finds "metal". */
function sameWord(a: string, b: string): boolean {
	return a === b || a === `${b}s` || b === `${a}s`;
}

function textScore(item: CatalogGradient, word: string): number {
	const parts = item.name.split("-");
	if (item.tag === word || parts.some((part) => sameWord(part, word))) return 3;
	if (item.picks.some((pick) => pick.toLowerCase().split(/\W+/).some((part) => sameWord(part, word)))) return 2.5;
	if (word.length >= 3 && parts.some((part) => part.startsWith(word))) return 1.5;
	return 0;
}

/**
 * Ranks the catalog. Color words in the query ("purple") match by actual color as well as by name, so
 * a gradient does not have to be called purple to be found.
 */
export function searchCatalog({ query = "", colors: wanted = [], tag, tone, limit = 8 }: CatalogSearch): CatalogGradient[] {
	const words = query.toLowerCase().split(/[^a-z0-9#]+/).filter((word) => word && !STOP_WORDS.has(word));
	const wordTone = words.find((word) => word === "dark" || word === "light") as "dark" | "light" | undefined;
	const rest = words.filter((word) => word !== wordTone);
	const targetTone = tone ?? wordTone;
	const explicit = wanted.map((color) => rgbToHex(requireColor(color)));

	const scored = catalog
		.filter((item) => (!tag || item.tag === tag) && (!targetTone || toneOf(item) === targetTone))
		.map((item) => {
			let score = 0;
			let matchedWords = 0;
			for (const word of rest) {
				const color = colorScore(item, word);
				// Some gradients are named after a color they do not show; looks win over the name.
				const misnamed = word in EVERYDAY_COLORS && color === 0;
				const text = misnamed ? textScore(item, word) / 3 : textScore(item, word);
				if (text || color) matchedWords += 1;
				// A gradient that is called blue and looks blue beats one that only does either.
				score += Math.max(text, color) + Math.min(text, color) * 0.3;
			}
			const distance = explicit.length ? gradientColorDistance(item.colors, explicit) : 0;
			// Tone and colors already narrow the list, so unknown words must not empty it.
			const narrowed = rest.length === 0 || Boolean(targetTone) || explicit.length > 0;
			return { item, score: score - distance * 12, relevant: narrowed || matchedWords > 0 };
		})
		.filter(({ relevant }) => relevant)
		.sort((a, b) => b.score - a.score);

	return scored.slice(0, limit).map(({ item }) => item);
}

export function listCollections(): { tag: TagId; count: number; example: string }[] {
	return tagOrder.map((tag) => {
		const items = catalog.filter((item) => item.tag === tag);
		return { tag, count: items.length, example: items[Math.floor(items.length / 2)]?.name ?? "" };
	});
}
