import {
	alphaOf,
	blend,
	confusedPairs,
	contrastLevel,
	contrastRatio,
	createTheme,
	DEFAULT_RADIUS,
	encodePalette,
	ensureContrast,
	pickBrand,
	requireColor,
	rgbToHex,
	VISION_TYPES,
	type ContrastLevel,
	type Neutral,
	type Theme,
} from "@/lib/color";
import { searchCatalog, SITE_URL, type CatalogGradient } from "./catalog";

/** What the MCP tools and the command line both answer with, so an agent and a person get the same result. */

export const toHexStrict = (color: string) => rgbToHex(requireColor(color));

export const newSeed = () => Math.floor(Math.random() * 1_000_000);

/** Pairs that look the same to some people, such as "#a4501f and #5b6b2f (protanopia)". */
export const mergingColors = (colors: readonly string[]) =>
	VISION_TYPES.flatMap((type) => confusedPairs(colors, type).map(([a, b]) => `${a} and ${b} (${type})`));

export const GRADIENT_FORMATS = ["css", "tailwind", "react", "scss", "swiftui", "flutter"] as const;
export type GradientFormat = (typeof GRADIENT_FORMATS)[number];

export function gradientCode(item: CatalogGradient, format: GradientFormat): string {
	if (format === "swiftui" || format === "flutter") {
		const native = item.snippets[format];
		if (!native.available) throw new Error(`${item.name}: ${native.reason} Use css instead, or pick a linear gradient.`);
		return native.code;
	}
	return item.snippets[format];
}

/** Words that match nothing in a family still show the family: it was found, and is worth a look. */
export function searchGradients(input: Parameters<typeof searchCatalog>[0]): { found: CatalogGradient[]; wholeFamily: boolean } {
	const found = searchCatalog(input);
	const wholeFamily = found.length === 0 && Boolean(input.tag && input.query);
	return { found: wholeFamily ? searchCatalog({ ...input, query: undefined }) : found, wholeFamily };
}

export function themeFrom(brand: string | undefined, palette: string[] | undefined, neutral: Neutral): Theme {
	const main = brand ?? (palette && pickBrand(palette));
	if (!main) throw new Error("Give a brand color, a palette, or both.");
	return createTheme(main, neutral, palette);
}

/** A sentence for each mode where the brand color itself could not be the button color. */
export function changedPrimary(theme: Theme, main: string): string[] {
	return (["light", "dark"] as const)
		.filter((mode) => theme[mode].primary !== main)
		.map((mode) => `In ${mode} mode primary is ${theme[mode].primary}, because ${main} would disappear there.`);
}

export interface ContrastCheck {
	foreground: string;
	background: string;
	ratio: number;
	level: ContrastLevel;
	target: number;
	passes: boolean;
	/** The closest text color that passes, or the best there is when none does. Only when the pair fails. */
	suggestion?: { color: string; ratio: number; passes: boolean };
}

export function checkContrast(written: string, background: string, target: number): ContrastCheck {
	if (alphaOf(background) < 1) {
		throw new Error(`${background} is see-through, so its contrast depends on what is behind it. Give the solid color people see.`);
	}
	// Text such as rgb(255 255 255 / 60%) is as dim as it looks on this background.
	const opacity = alphaOf(written);
	const seen = opacity < 1 ? blend(written, background, opacity) : written;
	const ratio = contrastRatio(seen, background);
	const check = { foreground: toHexStrict(seen), background: toHexStrict(background), ratio, level: contrastLevel(ratio), target, passes: ratio >= target };
	if (check.passes) return check;
	const color = ensureContrast(seen, background, target);
	const reached = contrastRatio(color, background);
	return { ...check, suggestion: { color, ratio: reached, passes: reached >= target } };
}

/** `brand` tells the page which color a theme made there must keep as the main one. */
export const paletteLink = (colors: readonly string[], brand?: string) =>
	`${SITE_URL}/generator/palette/?colors=${encodePalette(colors)}${brand ? `&color=${toHexStrict(brand).slice(1)}` : ""}`;

export const scaleLink = (color: string, prefix: string) =>
	`${SITE_URL}/generator/scale/?color=${toHexStrict(color).slice(1)}${prefix === "brand" ? "" : `&name=${prefix}`}`;

export const contrastLink = ({ foreground, background }: ContrastCheck) =>
	`${SITE_URL}/generator/contrast/?text=${foreground.slice(1)}&background=${background.slice(1)}`;

export const themeLink = (main: string, palette: string[] | undefined, neutral: Neutral, radius: number) =>
	`${SITE_URL}/generator/theme/?color=${main.slice(1)}${palette ? `&colors=${encodePalette(palette)}` : ""}${neutral === "gray" ? "&neutral=gray" : ""}${radius === DEFAULT_RADIUS ? "" : `&radius=${radius}`}`;

/** A palette made from a brand color, as a theme where that color stays the main one. */
export const brandThemeLink = (brand: string, palette: string[]) => themeLink(toHexStrict(brand), palette, "tinted", DEFAULT_RADIUS);
