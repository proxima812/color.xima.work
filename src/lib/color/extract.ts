import { colorDistance, hexToOklch, rgbToHex } from "./convert";
import { createPalette, DEFAULT_PALETTE_SIZE } from "./palette";

/** Colors closer than this would look like one swatch. */
const MIN_DISTANCE = 0.05;
/** Beyond this, being even further apart no longer makes a color a better pick. */
const FAR_ENOUGH = 0.3;

/**
 * The main colors of an image, dark to light, from RGBA pixels such as canvas `getImageData().data`.
 * Every color is one that is really in the picture, not an average of unrelated areas. Returns null
 * when all pixels are transparent.
 */
export function extractPalette(pixels: ArrayLike<number>, size = DEFAULT_PALETTE_SIZE): string[] | null {
	// Similar pixels share a bin: 16 levels per channel.
	const bins = new Map<number, { count: number; r: number; g: number; b: number }>();
	let total = 0;
	for (let i = 0; i + 3 < pixels.length; i += 4) {
		if (pixels[i + 3] < 128) continue;
		const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
		const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
		const bin = bins.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
		bin.count += 1;
		bin.r += r;
		bin.g += g;
		bin.b += b;
		bins.set(key, bin);
		total += 1;
	}
	if (total === 0) return null;

	const candidates = [...bins.values()]
		.sort((a, b) => b.count - a.count)
		.slice(0, 512)
		.map(({ count, r, g, b }) => {
			const hex = rgbToHex({ r: r / count / 255, g: g / count / 255, b: b / count / 255 });
			// The root keeps a big sky from hiding a small red boat; vivid colors get a head start.
			return { hex, weight: Math.sqrt(count / total) * (0.35 + hexToOklch(hex).c * 4), distance: FAR_ENOUGH };
		});

	const picked: string[] = [];
	while (picked.length < size) {
		const best = candidates.reduce((a, b) => (b.weight * b.distance > a.weight * a.distance ? b : a));
		if (best.distance < MIN_DISTANCE) break;
		picked.push(best.hex);
		for (const candidate of candidates) {
			const distance = colorDistance(candidate.hex, best.hex);
			candidate.distance = Math.min(candidate.distance, distance < MIN_DISTANCE ? 0 : distance);
		}
	}
	// A one-color image still deserves a palette.
	if (picked.length < 2) return createPalette(picked[0], "monochromatic", size);
	return picked.sort((a, b) => hexToOklch(a).l - hexToOklch(b).l);
}
