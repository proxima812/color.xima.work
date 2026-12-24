import { hexToOklch, oklchToHex, requireColor, rgbToHex } from "./convert";

/** WCAG 2.x relative luminance. */
export function relativeLuminance(input: string): number {
	const { r, g, b } = requireColor(input);
	const [lr, lg, lb] = [r, g, b].map((channel) =>
		channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
	);
	return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

/** WCAG 2.x contrast ratio, 1 to 21. Order does not matter. */
export function contrastRatio(a: string, b: string): number {
	const [high, low] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
	return (high + 0.05) / (low + 0.05);
}

/** The solid color people see when `color` at this opacity lies on `background`, mixed the way browsers do. */
export function blend(color: string, background: string, opacity: number): string {
	const [top, under] = [requireColor(color), requireColor(background)];
	const mix = (channel: "r" | "g" | "b") => top[channel] * opacity + under[channel] * (1 - opacity);
	return rgbToHex({ r: mix("r"), g: mix("g"), b: mix("b") });
}

export type ContrastLevel = "AAA" | "AA" | "AA large" | "fail";

export function contrastLevel(ratio: number): ContrastLevel {
	if (ratio >= 7) return "AAA";
	if (ratio >= 4.5) return "AA";
	if (ratio >= 3) return "AA large";
	return "fail";
}

/** Rounded down, so 4.499 never reads as a passing 4.5. */
export function formatRatio(ratio: number): string {
	return `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`;
}

export function bestTextColor(background: string, dark = "#09090b", light = "#ffffff"): string {
	return contrastRatio(background, dark) >= contrastRatio(background, light) ? dark : light;
}

/** Near-black or white for text over many colors: whichever stays readable on more of them. */
export function readableTextColor(backgrounds: readonly string[], dark = "#09090b", light = "#ffffff"): string {
	const votes = backgrounds.filter((background) => bestTextColor(background, dark, light) === dark).length;
	return votes * 2 >= backgrounds.length ? dark : light;
}

/**
 * The closest color to `foreground` that reaches `target` contrast on `background`, found by moving
 * lightness only. Falls back to black or white when the hue cannot get there.
 */
export function ensureContrast(foreground: string, background: string, target = 4.5): string {
	const start = rgbToHex(requireColor(foreground));
	if (contrastRatio(start, background) >= target) return start;

	const color = hexToOklch(start);
	for (let offset = 0.005; offset <= 1; offset += 0.005) {
		for (const l of [color.l - offset, color.l + offset]) {
			if (l < 0 || l > 1) continue;
			const candidate = oklchToHex({ ...color, l });
			if (contrastRatio(candidate, background) >= target) return candidate;
		}
	}
	return bestTextColor(background, "#000000", "#ffffff");
}
