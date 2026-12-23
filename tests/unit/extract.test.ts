import { describe, expect, test } from "bun:test";
import { colorDistance, extractPalette, requireColor } from "@/lib/color";

/** RGBA pixels: `[color, count, alpha]` areas one after another. */
function image(...areas: Array<[string, number, number?]>): number[] {
	return areas.flatMap(([color, count, alpha = 255]) => {
		const { r, g, b } = requireColor(color);
		return Array.from({ length: count }, () => [r * 255, g * 255, b * 255, alpha]).flat();
	});
}

describe("palette from an image", () => {
	test("finds the areas, dark to light", () => {
		expect(extractPalette(image(["#fafafa", 300], ["#1e3a8a", 500], ["#f97316", 200]), 3)).toEqual(["#1e3a8a", "#f97316", "#fafafa"]);
	});

	test("a small vivid detail beats a second shade of the background", () => {
		const palette = extractPalette(image(["#94a3b8", 600], ["#8595ac", 380], ["#dc2626", 20]), 2)!;
		expect(palette).toContain("#dc2626");
	});

	test("never repeats a color, even when fewer exist than asked for", () => {
		const palette = extractPalette(image(["#111111", 50], ["#141414", 50], ["#ff0000", 50]), 5)!;
		expect(palette).toHaveLength(2);
		expect(colorDistance(palette[0], palette[1])).toBeGreaterThan(0.05);
	});

	test("ignores transparent pixels", () => {
		expect(extractPalette(image(["#00ff00", 900, 0], ["#111111", 50], ["#ffffff", 50]), 5)).toEqual(["#111111", "#ffffff"]);
		expect(extractPalette(image(["#00ff00", 10, 0]))).toBeNull();
		expect(extractPalette([])).toBeNull();
	});

	test("a one-color image still gives a full palette with that color", () => {
		const palette = extractPalette(image(["#7c3aed", 100]), 5)!;
		expect(palette).toHaveLength(5);
		expect(palette).toContain("#7c3aed");
	});
});
