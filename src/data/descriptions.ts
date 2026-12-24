import { hexToOklch } from "@/lib/color";

/** Where each everyday hue ends, in OKLCH degrees. Past the last one it is pink again. */
const HUES: ReadonlyArray<readonly [end: number, word: string]> = [
	[10, "pink"],
	[36, "red"],
	[63, "orange"],
	[82, "gold"],
	[115, "yellow"],
	[139, "lime"],
	[172, "green"],
	[200, "teal"],
	[228, "cyan"],
	[272, "blue"],
	[286, "indigo"],
	[299, "violet"],
	[313, "purple"],
	[336, "magenta"],
	[360, "pink"],
];

/** The plain word a person would use for a color. */
export function colorWord(hex: string): string {
	const { l, c, h } = hexToOklch(hex);
	if (l > 0.96) return "white";
	if (l < 0.2) return "black";
	if (c < 0.035) return l > 0.9 ? "white" : l < 0.3 ? "black" : "gray";
	const warm = h > 36 && h < 100;
	if (warm && ((l < 0.6 && c < 0.13) || (l < 0.78 && c < 0.08))) return "brown";
	if (warm && l > 0.78 && c < 0.08) return "beige";
	// Light or dusty red is what people call pink.
	if (h > 10 && h < 36 && (l > 0.75 || (l > 0.65 && c < 0.1))) return "pink";
	return HUES.find(([end]) => h < end)?.[1] ?? "pink";
}

const NEUTRALS = new Set(["white", "gray", "black"]);

const TYPES: ReadonlyArray<readonly [prefix: string, label: string]> = [
	["mesh-", "mesh gradient"],
	["glow-", "glow gradient"],
	["linear-", "linear gradient"],
	["radial-", "radial gradient"],
	["conic-", "conic gradient"],
	["repeating-", "repeating gradient"],
	["multi-stop-", "multi-stop gradient"],
	["transparent-", "translucent gradient"],
	["border-", "gradient border"],
	["noise-", "grainy gradient"],
	["femme-", "soft gradient"],
	["masc-", "bold gradient"],
];

function list(words: readonly string[]): string {
	if (words.length < 3) return words.join(" and ");
	return `${words.slice(0, -1).join(", ")}, and ${words[words.length - 1]}`;
}

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

/** One sentence on how the gradient looks, from its real colors, and one on what to do with it. */
export function describeGradient(name: string, colors: readonly string[]): string {
	const words = [...new Set(colors.map(colorWord))];
	// Black and white only matter when there is little else to say.
	const hues = words.filter((word) => !NEUTRALS.has(word));
	const shown = (hues.length > 1 ? hues : [...hues, ...words.filter((word) => NEUTRALS.has(word))]).slice(0, 3);
	const action = "Copy it as CSS, Tailwind, or React, or change its colors.";

	if (name.startsWith("flag-")) {
		const country = name.slice(5).split("-").map(capitalize).join(" ");
		return `Gradient in the colors of the ${country} flag: ${list(words)}. ${action}`;
	}
	const type = TYPES.find(([prefix]) => name.startsWith(prefix))?.[1] ?? "gradient";
	return `${capitalize(`${list(shown)} ${type}`.trim())}. ${action}`;
}
