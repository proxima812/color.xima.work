import { colorDistance, linearRgb, requireColor, rgbFromLinear, rgbToHex } from "./convert";

export const VISION_TYPES = ["protanopia", "deuteranopia", "tritanopia"] as const;
export type VisionType = (typeof VISION_TYPES)[number];

/** Machado, Oliveira & Fernandes (2009), full severity, applied to linear RGB. */
const MATRICES: Record<VisionType, readonly (readonly [number, number, number])[]> = {
	protanopia: [
		[0.152286, 1.052583, -0.204868],
		[0.114503, 0.786281, 0.099216],
		[-0.003882, -0.048116, 1.051998],
	],
	deuteranopia: [
		[0.367322, 0.860646, -0.227968],
		[0.280085, 0.672501, 0.047413],
		[-0.01182, 0.04294, 0.968881],
	],
	tritanopia: [
		[1.255528, -0.076749, -0.178779],
		[-0.078411, 0.930809, 0.147602],
		[0.004733, 0.691367, 0.3039],
	],
};

/** Roughly how a color looks to someone with a complete form of this color blindness. */
export function simulateVision(color: string, type: VisionType): string {
	const { r, g, b } = linearRgb(requireColor(color));
	const [red, green, blue] = MATRICES[type].map(([x, y, z]) => x * r + y * g + z * b);
	return rgbToHex(rgbFromLinear({ r: red, g: green, b: blue }));
}

/** Pairs that are easy to tell apart normally and merge with this color blindness. */
export function confusedPairs(colors: readonly string[], type: VisionType): [string, string][] {
	const seen = colors.map((color) => simulateVision(color, type));
	const pairs: [string, string][] = [];
	for (let a = 0; a < colors.length; a += 1) {
		for (let b = a + 1; b < colors.length; b += 1) {
			const distinct = colorDistance(colors[a], colors[b]) >= 0.1;
			if (distinct && colorDistance(seen[a], seen[b]) < 0.06) pairs.push([colors[a], colors[b]]);
		}
	}
	return pairs;
}
