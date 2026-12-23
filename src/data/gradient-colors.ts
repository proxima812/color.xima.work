import { colorDistance, hexToOklch, toHex } from "@/lib/color";

/** Stops fainter than this only tint what is behind them, so they do not count as a visible color. */
const MIN_ALPHA = 0.2;
/** Colors closer than this look the same at a glance. */
const SAME_COLOR = 0.06;

function alphaOf(token: string): number {
	const hex = token.match(/^#(?:[0-9a-f]{3}([0-9a-f])|[0-9a-f]{6}([0-9a-f]{2}))$/i);
	if (hex) return Number.parseInt(hex[1] ? hex[1] + hex[1] : hex[2], 16) / 255;
	const alpha = token.match(/^(?:rgba?|hsla?|oklch)\((?:.*\/\s*|(?:[^,]+,){3}\s*)([\d.]+)(%?)\s*\)$/i);
	if (!alpha) return 1;
	return Number.parseFloat(alpha[1]) / (alpha[2] ? 100 : 1);
}

/**
 * The visible colors of a CSS rule as hex, in source order and without near-duplicates. Reads
 * `background-image` and `background-color` only; borders and shadows are not what people search for.
 */
export function extractRuleColors(css: string): string[] {
	const backgrounds = css.match(/background(?:-image|-color)?\s*:[^;}]*/gi)?.join(" ") ?? "";
	const tokens = backgrounds.match(/#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|oklch)\([^()]*\)|\b(?:white|black)\b/gi) ?? [];
	const colors: string[] = [];
	for (const token of tokens) {
		const hex = alphaOf(token) >= MIN_ALPHA ? toHex(token) : null;
		if (hex && colors.every((color) => colorDistance(color, hex) > SAME_COLOR)) colors.push(hex);
	}
	return colors;
}

/**
 * How far a gradient is from the wanted colors, 0 being a perfect match. Every wanted color has to be
 * present, and gradients full of other colors rank a little lower.
 */
export function gradientColorDistance(gradientColors: readonly string[], wanted: readonly string[]): number {
	if (gradientColors.length === 0 || wanted.length === 0) return Number.POSITIVE_INFINITY;
	const nearest = (color: string, pool: readonly string[]) =>
		Math.min(...pool.map((candidate) => colorDistance(color, candidate)));
	const misses = wanted.map((color) => nearest(color, gradientColors));
	// The worst miss counts as much as the average, so one perfect color cannot hide an absent one.
	const missing = (misses.reduce((sum, miss) => sum + miss, 0) / misses.length + Math.max(...misses)) / 2;
	const noise = gradientColors.reduce((sum, color) => sum + nearest(color, wanted), 0) / gradientColors.length;
	return missing + noise * 0.35;
}

/**
 * How much of a gradient belongs to a color word, 0-1. "Purple" covers every lightness of that hue, so
 * this compares hues and ignores lightness, unlike {@link gradientColorDistance}.
 */
export function hueShare(gradientColors: readonly string[], hue: number): number {
	if (gradientColors.length === 0) return 0;
	const total = gradientColors.reduce((sum, color) => {
		const { c, h } = hexToOklch(color);
		const apart = Math.abs(((h - hue + 540) % 360) - 180);
		return sum + Math.max(0, 1 - apart / 40) * Math.min(1, c / 0.12);
	}, 0);
	return total / gradientColors.length;
}

/** Average lightness, 0-1. Decides whether a gradient counts as dark or light. */
export function gradientLightness(colors: readonly string[]): number {
	if (colors.length === 0) return 0.5;
	return colors.reduce((sum, color) => sum + hexToOklch(color).l, 0) / colors.length;
}
