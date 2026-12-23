import { hexToOklch, oklchToHex, requireColor, rgbToHex } from "./convert";

export const SCALE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type ScaleStep = (typeof SCALE_STEPS)[number];

export interface ScaleColor {
	step: ScaleStep;
	hex: string;
	/** `true` for the step that holds the input color unchanged. */
	base: boolean;
}

const LIGHTNESS = [0.977, 0.948, 0.896, 0.822, 0.734, 0.645, 0.56, 0.48, 0.405, 0.335, 0.245];

/**
 * A Tailwind-style 50-950 scale around one color. The color itself lands unchanged on the step whose
 * lightness is closest; the others are stretched to fit, so the scale always gets darker step by step.
 */
export function createScale(input: string): ScaleColor[] {
	const baseHex = rgbToHex(requireColor(input));
	const base = hexToOklch(baseHex);
	const last = LIGHTNESS.length - 1;
	const anchor = LIGHTNESS.reduce(
		(best, l, index) => (Math.abs(l - base.l) < Math.abs(LIGHTNESS[best] - base.l) ? index : best),
		0,
	);

	return SCALE_STEPS.map((step, index) => {
		if (index === anchor) return { step, hex: baseHex, base: true };

		const end = LIGHTNESS[index < anchor ? 0 : last];
		const l = end + ((LIGHTNESS[index] - end) * (base.l - end)) / (LIGHTNESS[anchor] - end || 1);
		// Tints and shades hold less color; fading chroma toward both ends keeps them from glowing.
		const fade =
			index < anchor ? ((1 - l) / Math.max(1 - base.l, 0.001)) ** 0.85 : (l / Math.max(base.l, 0.001)) ** 0.7;
		return { step, hex: oklchToHex({ l, c: base.c * Math.min(fade, 1), h: base.h }), base: false };
	});
}
