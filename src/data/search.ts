import { hexToOklch, requireColor, rgbToHex, toHex } from "@/lib/color";
import { gradientColorDistance, gradientLightness, hueShare } from "./gradient-colors";

/** The part of a gradient that search looks at. */
export interface SearchableGradient {
	name: string;
	tag: string;
	colors: readonly string[];
	/** Titles of the curated picks that include it. */
	picks: readonly string[];
}

export interface GradientSearch {
	query?: string;
	colors?: readonly string[];
	tag?: string;
	tone?: "light" | "dark";
	/** Drop partial matches when at least one gradient matches every word. */
	everyWord?: boolean;
	/** Read "dark" and "light" as ordinary words. By default they filter by lightness. */
	plainTone?: boolean;
}

const FLAG_PENALTY = 2;

/** Words that say nothing about which gradient fits. */
const STOP_WORDS = new Set("a an and background backgrounds color colors css for gradient gradients in of on or the to with".split(" "));

/** Dark or light by average lightness; the middle belongs to neither. */
function toneOf(item: SearchableGradient): "light" | "dark" | null {
	const lightness = gradientLightness(item.colors);
	// Glows are translucent over a dark base, so a dark card averages lighter than it looks.
	if (lightness < 0.58) return "dark";
	return lightness > 0.78 ? "light" : null;
}

/** A Map, because a plain object also answers to words such as "constructor". */
const lookup = <T>(words: Record<string, T>) => new Map(Object.entries(words));

/** CSS `purple` is a dull magenta; these are the hues people mean by the everyday words. */
const EVERYDAY_COLORS = lookup<string>({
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
});

/** Words for a mood, by the colors people picture. A gradient called that still ranks first. */
const MOOD_COLORS = lookup<readonly string[]>({
	ocean: ["blue", "cyan", "teal"],
	sea: ["blue", "cyan", "teal"],
	water: ["blue", "cyan"],
	sky: ["blue", "cyan"],
	forest: ["green", "emerald"],
	nature: ["green", "lime"],
	sunset: ["orange", "pink"],
	sunrise: ["orange", "yellow"],
	fire: ["red", "orange"],
	lava: ["red", "orange"],
	lavender: ["violet"],
	mint: ["emerald"],
	spring: ["green", "pink"],
	summer: ["yellow", "orange", "cyan"],
	tropical: ["teal", "orange", "pink"],
	autumn: ["orange", "red"],
	winter: ["blue", "cyan"],
	halloween: ["orange"],
	christmas: ["red"],
	valentine: ["pink", "red"],
	love: ["pink", "red"],
	romantic: ["pink", "red"],
	cyberpunk: ["magenta", "cyan", "purple"],
	synthwave: ["magenta", "purple", "pink"],
	vaporwave: ["magenta", "cyan", "pink"],
	instagram: ["purple", "pink", "orange"],
	fintech: ["blue"],
	mustard: ["gold"],
});

export const COLOR_AND_MOOD_WORDS: readonly string[] = [...EVERYDAY_COLORS.keys(), ...MOOD_COLORS.keys()];

/** What else a word can be called here: gradients have names such as "espresso", not "coffee". */
const RELATED_WORDS = new Map<string, readonly string[]>(
	(
		[
			["grain grainy", "noise"],
			["glassmorphism frosted blur", "glass frost"],
			["holographic hologram iridescent", "opaline prism pearl"],
			["northern", "aurora borealis"],
			["pattern texture", "repeating"],
			["checkerboard checkered", "lattice grid weave"],
			["fabric textile cloth", "velvet silk satin linen corduroy velour"],
			["marble stone", "quartz porcelain granite sandstone"],
			["paper", "linen porcelain"],
			["metallic", "metal titanium steel chrome"],
			["coffee brown", "espresso bourbon copper"],
			["burgundy wine", "oxblood mulberry plum berry"],
			["skin nude", "peach sand blush"],
			["monochrome", "graphite slate onyx silver"],
			["minimal minimalist clean simple", "hairline porcelain linen fog"],
			["luxury premium expensive", "gold champagne velvet noir"],
			["vintage retro", "riso film vinyl sand"],
			["wedding", "blush champagne pearl petal"],
			["kids playful fun", "candy pop bonbon soda"],
			["bold energetic bright vibrant", "neon pulse plasma volt"],
			["music", "vinyl pulse echo"],
			["ai", "siri gemini aura"],
			["apple", "siri titanium sonoma monterey sequoia"],
			["dashboard saas app", "ui"],
		] as const
	).flatMap(([words, names]) => words.split(" ").map((word) => [word, names.split(" ")] as const)),
);

const hueOf = (hex: string) => hexToOklch(hex).h;

function moodScore(item: SearchableGradient, word: string): number {
	const hues = MOOD_COLORS.get(word)?.map((color) => hueOf(EVERYDAY_COLORS.get(color)!));
	if (!hues || item.colors.length === 0) return 0;
	// Each color counts once, for the closest hue of the mood.
	const share = item.colors.reduce((sum, color) => sum + Math.max(...hues.map((hue) => hueShare([color], hue))), 0) / item.colors.length;
	return share < 0.5 ? 0 : share * 2;
}

function colorScore(item: SearchableGradient, word: string): number {
	if (MOOD_COLORS.get(word)) return moodScore(item, word);
	// CSS `brown` is a red, and real brown has the hue of orange, so its lightness matters too.
	const brown = word === "brown";
	const hex = brown ? "#855a3c" : (EVERYDAY_COLORS.get(word) ?? toHex(word));
	if (!hex) return 0;
	const { c, h } = hexToOklch(hex);
	// An exact hex, or a word with hardly any hue such as "white" or "beige", is compared as a color.
	if (!EVERYDAY_COLORS.get(word) && (brown || word.startsWith("#") || c < 0.05)) {
		return Math.max(0, 1 - gradientColorDistance(item.colors, [hex]) / 0.2) * 3;
	}
	const share = hueShare(item.colors, h);
	return share < 0.15 ? 0 : share * 3;
}

/** "button" finds "Buttons & badges", and "metals" finds "metal". */
function sameWord(a: string, b: string): boolean {
	return a === b || a === `${b}s` || b === `${a}s`;
}

function textScore(item: SearchableGradient, word: string): number {
	const parts = item.name.split("-");
	if (item.tag === word || parts.some((part) => sameWord(part, word))) return 3;
	if (item.picks.some((pick) => pick.toLowerCase().split(/\W+/).some((part) => sameWord(part, word)))) return 2.5;
	if (word.length >= 3 && parts.some((part) => part.startsWith(word))) return 1.5;
	return 0;
}

/**
 * Ranks gradients, best first. Color words in the query ("purple") match by actual color as well as by
 * name, so a gradient does not have to be called purple to be found. The site and the MCP server share
 * this, so both give the same answers.
 */
export function rankGradients<T extends SearchableGradient>(
	items: readonly T[],
	{ query = "", colors: wanted = [], tag, tone, everyWord = false, plainTone = false }: GradientSearch,
): T[] {
	// "café" is "cafe". Letters of other alphabets match nothing here.
	const latin = query.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase();
	const words = latin.split(/[^a-z0-9#]+/).filter((word) => word && !STOP_WORDS.has(word));
	const wordTone = plainTone
		? undefined
		: (words.find((word) => word === "dark" || word === "light") as "dark" | "light" | undefined);
	const rest = words.filter((word) => word !== wordTone);
	// A search in another language must not look as if it found the whole catalog.
	if (words.length === 0 && /[^\p{Script=Latin}\P{L}]/u.test(latin) && !tone && !wanted.length) return [];
	const colorWords = rest.filter((word) => EVERYDAY_COLORS.has(word)).length;
	const several = colorWords > 1;
	const targetTone = tone ?? wordTone;
	const explicit = wanted.map((color) => rgbToHex(requireColor(color)));

	const scored = items
		.filter((item) => (!tag || item.tag === tag) && (!targetTone || toneOf(item) === targetTone))
		.map((item) => {
			let score = 0;
			let matchedWords = 0;
			let named = false;
			let missingColors = 0;
			let leastColor = Number.POSITIVE_INFINITY;
			for (const word of rest) {
				const color = colorScore(item, word);
				// Some gradients are named after a color they do not show; looks win over the name.
				const misnamed = EVERYDAY_COLORS.has(word) && color === 0;
				const text = misnamed ? textScore(item, word) / 3 : textScore(item, word);
				const related = Math.max(0, ...(RELATED_WORDS.get(word) ?? []).map((name) => textScore(item, name))) * 0.7;
				if (text || color || related) matchedWords += 1;
				if (text) named = true;
				if (EVERYDAY_COLORS.has(word) && color === 0) missingColors += 1;
				if (several && EVERYDAY_COLORS.has(word)) {
					// "blue and orange" is about the mix, so a name with one of them helps only a little.
					leastColor = Math.min(leastColor, color);
					score += color + text * 0.3;
					continue;
				}
				// A gradient that is called blue and looks blue beats one that only does either.
				score += Math.max(text, color, related) + Math.min(text, color) * 0.3;
			}
			const waitingFlag = item.tag === "flag" && tag !== "flag" && !named;
			if (several && !missingColors && !waitingFlag) score += 3 + leastColor;
			// "purple aurora" means purple: a green aurora comes after everything clearly purple.
			if (missingColors) score *= 0.3 ** (missingColors / colorWords);
			// Flags hold the purest reds and blues, but nobody looks for a background there unless they say so.
			if (waitingFlag) score -= FLAG_PENALTY;
			const distance = explicit.length ? gradientColorDistance(item.colors, explicit) : 0;
			// Tone and colors already narrow the list, so unknown words must not empty it.
			const narrowed = rest.length === 0 || Boolean(targetTone) || explicit.length > 0;
			return { item, score: score - distance * 12, matchedWords, relevant: narrowed || matchedWords > 0 };
		})
		.filter(({ relevant }) => relevant)
		.sort((a, b) => b.score - a.score);

	const complete = everyWord ? scored.filter(({ matchedWords }) => matchedWords === rest.length) : [];
	return (complete.length ? complete : scored).map(({ item }) => item);
}
