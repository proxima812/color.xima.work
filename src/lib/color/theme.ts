import { bestTextColor, ensureContrast } from "./contrast";
import { formatOklch, hexToOklch, normalizeHue, oklchToHex, requireColor, rgbToHex } from "./convert";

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

/**
 * Light and dark themes from one brand color. The brand color stays exact as `primary` in the light
 * theme; the dark theme lightens it only when it would disappear into the background.
 */
export function createTheme(brand: string, neutral: Neutral = "tinted"): Theme {
	const primary = rgbToHex(requireColor(brand));
	const { c, h } = hexToOklch(primary);
	const tint = neutral === "tinted" ? Math.min(1, c / 0.1) : 0;
	const grey = (l: number, chroma: number) => oklchToHex({ l, c: chroma * tint, h });
	const accent = Math.min(c, 0.12);
	const charts = (l: number) =>
		CHART_HUES.map((offset) => oklchToHex({ l, c: Math.max(0.1, Math.min(c, 0.17)), h: normalizeHue(h + offset) }));

	const build = (tokens: {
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
		primary: string;
		destructive: string;
		charts: string[];
	}): ThemeColors => ({
		background: tokens.background,
		foreground: tokens.foreground,
		card: tokens.card,
		"card-foreground": tokens.foreground,
		popover: tokens.card,
		"popover-foreground": tokens.foreground,
		primary: tokens.primary,
		"primary-foreground": textOn(tokens.primary),
		secondary: tokens.secondary,
		"secondary-foreground": tokens.foreground,
		muted: tokens.muted,
		"muted-foreground": readableOn(tokens.mutedText, [tokens.muted, tokens.background, tokens.card]),
		accent: tokens.accent,
		"accent-foreground": readableOn(tokens.accentText, [tokens.accent]),
		destructive: tokens.destructive,
		"destructive-foreground": textOn(tokens.destructive),
		border: tokens.border,
		input: tokens.input,
		ring: readableOn(primary, [tokens.background, tokens.card], 3),
		link: readableOn(primary, [tokens.background, tokens.card]),
		"chart-1": tokens.charts[0],
		"chart-2": tokens.charts[1],
		"chart-3": tokens.charts[2],
		"chart-4": tokens.charts[3],
		"chart-5": tokens.charts[4],
	});

	const darkBackground = grey(0.16, 0.012);
	return {
		light: build({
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
			primary,
			destructive: "#dc2626",
			charts: charts(0.6),
		}),
		dark: build({
			background: darkBackground,
			foreground: grey(0.97, 0.004),
			card: grey(0.205, 0.014),
			secondary: grey(0.275, 0.016),
			muted: grey(0.25, 0.014),
			mutedText: grey(0.71, 0.018),
			accent: oklchToHex({ l: 0.31, c: accent * 0.45, h }),
			accentText: oklchToHex({ l: 0.92, c: accent * 0.4, h }),
			border: grey(0.29, 0.014),
			input: grey(0.34, 0.016),
			primary: ensureContrast(primary, darkBackground, 3),
			destructive: "#ef4444",
			charts: charts(0.7),
		}),
	};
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

export interface FormatThemeOptions {
	notation?: "hex" | "oklch";
	/** `class` switches with `.dark` on `<html>`, `media` follows the operating system. */
	darkMode?: "class" | "media";
}

/**
 * Theme as CSS variables, or as `tailwind`: the same variables plus the `@theme inline` block that
 * shadcn/ui and Tailwind v4 projects expect.
 */
export function formatTheme(
	theme: Theme,
	format: ThemeFormat,
	{ notation = "hex", darkMode = "class" }: FormatThemeOptions = {},
): string {
	if (format === "json") return JSON.stringify(theme, null, 2);

	const variables = (colors: ThemeColors, indent: string) =>
		[
			...THEME_TOKENS.map(
				(token) => `${indent}--${token}: ${notation === "oklch" ? formatOklch(colors[token]) : colors[token]};`,
			),
			...(format === "tailwind" ? SIDEBAR_ALIASES.map(([name, source]) => `${indent}--${name}: var(--${source});`) : []),
		].join("\n");
	const light = `:root {\n  color-scheme: light;\n  --radius: 0.75rem;\n${variables(theme.light, "  ")}\n}`;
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
