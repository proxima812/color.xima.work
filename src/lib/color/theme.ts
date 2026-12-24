import { bestTextColor, blend, contrastRatio, ensureContrast, formatRatio } from "./contrast";
import { formatOklch, hexToOklch, mixColors, normalizeHue, oklchToHex, requireColor, rgbToHex } from "./convert";

/** Same names as shadcn/ui, so a theme drops into any project that uses it. `link` is the one addition. */
export const THEME_TOKENS = [
	"background",
	"foreground",
	"card",
	"card-foreground",
	"popover",
	"popover-foreground",
	"primary",
	"primary-foreground",
	"secondary",
	"secondary-foreground",
	"muted",
	"muted-foreground",
	"accent",
	"accent-foreground",
	"destructive",
	"destructive-foreground",
	"border",
	"input",
	"ring",
	"link",
	"chart-1",
	"chart-2",
	"chart-3",
	"chart-4",
	"chart-5",
] as const;
export type ThemeToken = (typeof THEME_TOKENS)[number];
export type ThemeColors = Record<ThemeToken, string>;

export interface Theme {
	light: ThemeColors;
	dark: ThemeColors;
}

export const NEUTRALS = ["tinted", "gray"] as const;
export type Neutral = (typeof NEUTRALS)[number];

/** Text and background pairs that every theme keeps at 4.5:1 or better. */
export const THEME_TEXT_PAIRS: ReadonlyArray<readonly [text: ThemeToken, background: ThemeToken]> = [
	["foreground", "background"],
	["card-foreground", "card"],
	["popover-foreground", "popover"],
	["primary-foreground", "primary"],
	["secondary-foreground", "secondary"],
	["muted-foreground", "muted"],
	["muted-foreground", "background"],
	["muted-foreground", "card"],
	["accent-foreground", "accent"],
	["destructive-foreground", "destructive"],
	["link", "background"],
	["link", "card"],
];

const CHART_HUES = [0, 65, 150, 215, 290];

/** Moves a text color until it reads on every background it is used on. */
function readableOn(color: string, backgrounds: readonly string[], target = 4.5): string {
	// The backgrounds of one theme are all light or all dark, so fixing one never breaks another.
	return backgrounds.reduce((current, background) => ensureContrast(current, background, target), color);
}

/** Black or white text can land at 4.46:1 on mid-tones; this nudges it over the line. */
function textOn(background: string): string {
	return ensureContrast(bestTextColor(background), background);
}

/** The colors of a palette by the part they can play on a page. */
function readPalette(palette: readonly string[]) {
	const colors = [...new Set(palette.map((color) => rgbToHex(requireColor(color))))].sort(
		(a, b) => hexToOklch(a).l - hexToOklch(b).l,
	);
	const ink = colors[0];
	const paper = colors.at(-1)!;
	const middle = colors.slice(1, -1);
	const accents = (middle.length ? middle : colors).toSorted((a, b) => hexToOklch(b).c - hexToOklch(a).c);
	return { ink, paper, accents };
}

/** The palette color that works best for buttons: vivid, and visible on the palette's own background. */
export function pickBrand(palette: readonly string[]): string {
	const { paper, accents } = readPalette(palette);
	const vivid = (color: string) => hexToOklch(color).c >= hexToOklch(accents[0]).c * 0.4;
	// A dull dark shade is easy to see too, but it is not what people remember the palette for.
	return accents.find((color) => vivid(color) && contrastRatio(color, paper) >= 3) ?? accents[0];
}

/** Below this a button has no visible edge: white on white is 1, a pale yellow about 1.1. */
const INVISIBLE = 1.2;

/** The brand color for buttons on this page, changed only when it would disappear there. */
function visiblePrimary(brand: string, mode: "light" | "dark", { background, foreground }: ThemeParts): string {
	if (mode === "dark") return ensureContrast(brand, background, 3);
	if (contrastRatio(brand, background) >= INVISIBLE) return brand;
	// White has no darker version of its own; a dark button is how white brands do it.
	return hexToOklch(brand).c < 0.02 ? foreground : ensureContrast(brand, background, 3);
}

/**
 * shadcn/ui writes `destructive` as text on a 10% tint of itself (20% in dark mode).
 * A red that reads there still works as a filled button.
 */
function readableRed(red: string, mode: "light" | "dark", surfaces: readonly string[]): string {
	const tint = mode === "light" ? 0.1 : 0.2;
	const color = hexToOklch(red);
	const step = mode === "light" ? -0.005 : 0.005;
	for (let l = color.l; l > 0 && l < 1; l += step) {
		const candidate = oklchToHex({ ...color, l });
		if (surfaces.every((surface) => contrastRatio(candidate, blend(candidate, surface, tint)) >= 4.5)) return candidate;
	}
	return red;
}

/** What one mode is made of before contrast fixes and derived tokens. */
interface ThemeParts {
	background: string;
	foreground: string;
	card: string;
	secondary: string;
	muted: string;
	mutedText: string;
	accent: string;
	accentText: string;
	border: string;
	input: string;
}

function brandParts(primary: string, neutral: Neutral): Record<"light" | "dark", ThemeParts> {
	const { c, h } = hexToOklch(primary);
	const tint = neutral === "tinted" ? Math.min(1, c / 0.1) : 0;
	const grey = (l: number, chroma: number) => oklchToHex({ l, c: chroma * tint, h });
	const accent = Math.min(c, 0.12);
	return {
		light: {
			background: grey(0.99, 0.003),
			foreground: grey(0.18, 0.02),
			card: "#ffffff",
			secondary: grey(0.955, 0.008),
			muted: grey(0.965, 0.006),
			mutedText: grey(0.52, 0.02),
			accent: oklchToHex({ l: 0.945, c: accent * 0.3, h }),
			accentText: oklchToHex({ l: 0.35, c: accent, h }),
			border: grey(0.915, 0.008),
			input: grey(0.87, 0.01),
		},
		dark: {
			background: grey(0.16, 0.012),
			foreground: grey(0.97, 0.004),
			card: grey(0.205, 0.014),
			secondary: grey(0.275, 0.016),
			muted: grey(0.25, 0.014),
			mutedText: grey(0.71, 0.018),
			accent: oklchToHex({ l: 0.31, c: accent * 0.45, h }),
			accentText: oklchToHex({ l: 0.92, c: accent * 0.4, h }),
			border: grey(0.29, 0.014),
			input: grey(0.34, 0.016),
		},
	};
}

/**
 * The page in light mode. A palette that ends in a paper color keeps it exact. A stronger color, like the pale green
 * or peach at the end of a generated palette, would flood the whole page, so only its hue stays.
 */
function lightPage(paper: string): string {
	const { l, c, h } = hexToOklch(paper);
	return l >= 0.95 && c <= 0.035 ? paper : oklchToHex({ l: 0.982, c: Math.min(c, 0.008), h });
}

/** The page in dark mode, by the same rule: an ink that is dark enough stays, any other gives its hue. */
function darkPage(ink: string): string {
	const { l, c, h } = hexToOklch(ink);
	return l <= 0.2 ? oklchToHex({ l, c: Math.min(c, 0.05), h }) : oklchToHex({ l: 0.2, c: Math.min(c, 0.022), h });
}

/** The palette's lightest color is the page, its darkest the text; the dark mode turns that around. */
function paletteParts(palette: readonly string[], primary: string): Record<"light" | "dark", ThemeParts> {
	const { ink, paper, accents } = readPalette(palette);
	const second = accents.find((color) => color !== primary) ?? primary;
	const light = lightPage(paper);
	const dark = darkPage(ink);
	const parts = (background: string, foreground: string, card: string, tint: number): ThemeParts => {
		const accent = mixColors(background, second, tint);
		const step = (amount: number) => mixColors(background, foreground, amount);
		return {
			background,
			foreground,
			card,
			secondary: step(0.08),
			muted: step(0.05),
			mutedText: step(0.62),
			accent,
			accentText: readableOn(foreground, [accent]),
			border: step(0.14),
			input: step(0.22),
		};
	};
	return {
		light: parts(light, ensureContrast(ink, light, 9), mixColors(light, "#ffffff", 0.7), 0.18),
		dark: parts(dark, ensureContrast(light, dark, 9), mixColors(dark, light, 0.05), 0.28),
	};
}

/**
 * Light and dark themes from one brand color. The brand color stays exact as `primary`, unless it
 * would disappear into the page: near-white on a light one, near-black on a dark one.
 *
 * With a `palette`, its other colors are used too: the lightest for the page (only its hue when it is too
 * strong for that), the darkest for text, the rest for accents and charts. Gray neutrals keep the page plain and take only accents and charts.
 */
export function createTheme(brand: string, neutral: Neutral = "tinted", palette: readonly string[] = []): Theme {
	const primary = rgbToHex(requireColor(brand));
	const { c, h } = hexToOklch(primary);
	const usePalette = palette.length > 1;
	const plain = brandParts(primary, neutral);
	const colored = usePalette ? paletteParts(palette, primary) : plain;
	const accents = usePalette ? readPalette(palette).accents.filter((color) => color !== primary) : [];

	const build = (mode: "light" | "dark", destructive: string, chartLightness: number): ThemeColors => {
		const parts = neutral === "gray" ? plain[mode] : colored[mode];
		const { background, foreground, card } = parts;
		const red = readableRed(destructive, mode, [background, card]);
		const modePrimary = visiblePrimary(primary, mode, parts);
		const derived = CHART_HUES.map((offset) =>
			oklchToHex({ l: chartLightness, c: Math.max(0.1, Math.min(c, 0.17)), h: normalizeHue(h + offset) }),
		);
		const charts = usePalette
			? [primary, ...accents, ...derived.slice(1)].map((color) => ensureContrast(color, card, 2)).slice(0, 5)
			: derived;
		return {
			background,
			foreground,
			card,
			"card-foreground": foreground,
			popover: card,
			"popover-foreground": foreground,
			primary: modePrimary,
			"primary-foreground": textOn(modePrimary),
			secondary: parts.secondary,
			"secondary-foreground": foreground,
			muted: parts.muted,
			"muted-foreground": readableOn(parts.mutedText, [parts.muted, background, card]),
			accent: parts.accent,
			"accent-foreground": readableOn(parts.accentText, [parts.accent]),
			destructive: red,
			"destructive-foreground": textOn(red),
			border: parts.border,
			input: parts.input,
			ring: readableOn(primary, [background, card], 3),
			link: readableOn(primary, [background, card]),
			"chart-1": charts[0],
			"chart-2": charts[1],
			"chart-3": charts[2],
			"chart-4": charts[3],
			"chart-5": charts[4],
		};
	};

	return { light: build("light", "#dc2626", 0.6), dark: build("dark", "#ef4444", 0.7) };
}

/**
 * shadcn/ui writes its link button in `primary`. The brand color stays exact there, so it can be too weak as text.
 * This says where, with the lowest contrast on the page and on cards. Empty when `primary` reads in both modes.
 */
export function linkButtonAdvice(theme: Theme): string {
	const lowest = (colors: ThemeColors, token: ThemeToken) =>
		Math.min(...(["background", "card"] as const).map((surface) => contrastRatio(colors[token], colors[surface])));
	const weak = (["light", "dark"] as const).filter((mode) => lowest(theme[mode], "primary") < 4.5);
	if (weak.length === 0) return "";
	const found = weak.map((mode) => `${formatRatio(lowest(theme[mode], "primary"))} in the ${mode} theme`).join(" and ");
	const fixed = formatRatio(Math.min(...weak.map((mode) => lowest(theme[mode], "link"))));
	return `The shadcn/ui link button writes in text-primary, which is too weak here: as low as ${found}. WCAG AA needs 4.5:1. Change it to text-link, which has at least ${fixed}.`;
}

/** shadcn/ui colors its sidebar separately. These follow the main tokens, so one theme covers it too. */
const SIDEBAR_ALIASES: ReadonlyArray<readonly [name: string, source: ThemeToken]> = [
	["sidebar", "card"],
	["sidebar-foreground", "card-foreground"],
	["sidebar-primary", "primary"],
	["sidebar-primary-foreground", "primary-foreground"],
	["sidebar-accent", "accent"],
	["sidebar-accent-foreground", "accent-foreground"],
	["sidebar-border", "border"],
	["sidebar-ring", "ring"],
];

export const THEME_FORMATS = ["css", "tailwind", "json"] as const;
export type ThemeFormat = (typeof THEME_FORMATS)[number];

/** Corner radius in rem, from square to very round. */
export const THEME_RADII = [0, 0.25, 0.5, 0.75, 1] as const;
export const DEFAULT_RADIUS = 0.75;

export interface FormatThemeOptions {
	notation?: "hex" | "oklch";
	/** `class` switches with `.dark` on `<html>`, `media` follows the operating system. */
	darkMode?: "class" | "media";
	/** Plain CSS only: one mode for everyone, with no switch. */
	only?: "light" | "dark";
	/** In rem. Cards and buttons in shadcn/ui follow it. */
	radius?: number;
}

export interface ShadcnItemOptions extends Pick<FormatThemeOptions, "notation" | "radius"> {
	name?: string;
	title?: string;
}

/**
 * Theme as CSS variables, or as `tailwind`: the same variables plus the `@theme inline` block that
 * shadcn/ui and Tailwind v4 projects expect.
 */
export function formatTheme(
	theme: Theme,
	format: ThemeFormat,
	{ notation = "hex", darkMode = "class", only, radius = DEFAULT_RADIUS }: FormatThemeOptions = {},
): string {
	if (format === "json") return JSON.stringify(theme, null, 2);

	const variables = (colors: ThemeColors, indent: string) =>
		[
			...THEME_TOKENS.map(
				(token) => `${indent}--${token}: ${notation === "oklch" ? formatOklch(colors[token]) : colors[token]};`,
			),
			...(format === "tailwind" ? SIDEBAR_ALIASES.map(([name, source]) => `${indent}--${name}: var(--${source});`) : []),
		].join("\n");
	const root = (mode: "light" | "dark") =>
		`:root {\n  color-scheme: ${mode};\n  --radius: ${radius}rem;\n${variables(theme[mode], "  ")}\n}`;
	if (only && format === "css") return root(only);
	const light = root("light");
	const dark =
		darkMode === "media"
			? `@media (prefers-color-scheme: dark) {\n  :root {\n    color-scheme: dark;\n${variables(theme.dark, "    ")}\n  }\n}`
			: `.dark {\n  color-scheme: dark;\n${variables(theme.dark, "  ")}\n}`;
	if (format === "css") return `${light}\n\n${dark}`;

	const variant = darkMode === "class" ? "@custom-variant dark (&:is(.dark *));\n\n" : "";
	const inline = [...THEME_TOKENS, ...SIDEBAR_ALIASES.map(([name]) => name)]
		.map((name) => `  --color-${name}: var(--${name});`)
		.join("\n");
	return `${variant}${light}\n\n${dark}\n\n@theme inline {\n  --radius-lg: var(--radius);\n${inline}\n}`;
}

/**
 * The theme as a shadcn/ui registry item: `shadcn add ./theme.json` puts it into a project and replaces
 * the colors that are there, instead of a paste by hand.
 */
export function shadcnItem(
	theme: Theme,
	{ name = "color-xima-theme", title = "color.xima theme", notation = "hex", radius = DEFAULT_RADIUS }: ShadcnItemOptions = {},
) {
	const variables = (colors: ThemeColors) => {
		const value = (token: ThemeToken) => (notation === "oklch" ? formatOklch(colors[token]) : colors[token]);
		return Object.fromEntries([
			...THEME_TOKENS.map((token) => [token, value(token)]),
			...SIDEBAR_ALIASES.map(([alias, source]) => [alias, value(source)]),
		]) as Record<string, string>;
	};
	return {
		$schema: "https://ui.shadcn.com/schema/registry-item.json",
		name,
		type: "registry:theme",
		title,
		cssVars: { light: { radius: `${radius}rem`, ...variables(theme.light) }, dark: variables(theme.dark) },
	};
}
