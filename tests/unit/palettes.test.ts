import { describe, expect, test } from "bun:test";
import { paletteMoods, paletteTitle, readyPalettes, searchPalettes } from "@/data/palettes";
import { colorDistance, contrastRatio, encodePalette } from "@/lib/color";

describe("ready palettes", () => {
	test("names and colors are unique, and every mood is filled", () => {
		expect(new Set(readyPalettes.map(({ name }) => name)).size).toBe(readyPalettes.length);
		expect(new Set(readyPalettes.map(({ colors }) => encodePalette(colors))).size).toBe(readyPalettes.length);
		for (const mood of paletteMoods) {
			expect(readyPalettes.filter(({ tag }) => tag === mood).length).toBeGreaterThanOrEqual(8);
		}
	});

	test("each has five different colors and readable text", () => {
		for (const { name, colors } of readyPalettes) {
			expect([name, colors.length]).toEqual([name, 5]);
			for (let i = 1; i < colors.length; i += 1) {
				expect([name, i, colorDistance(colors[i - 1], colors[i]) > 0.03]).toEqual([name, i, true]);
			}
			expect([name, contrastRatio(colors[0], colors[4]) >= 7]).toEqual([name, true]);
		}
	});

	test("search finds them by use, mood and color", () => {
		const first = (query: string) => searchPalettes({ query })[0];
		expect(first("bakery").picks).toContain("bakery");
		expect(first("dark").tag).toBe("dark");
		expect(first("coffee").name).toBe("coffee-break");
		expect(first("#1f4fd8").name).toBe("blueprint");
		expect(first("dark green").tag).toBe("dark");
		expect(searchPalettes({ query: "ocean" }).length).toBeGreaterThan(4);
		expect(searchPalettes({ mood: "vivid", colors: ["#e63946"] })[0].name).toBe("primary-school");
		expect(searchPalettes({})).toEqual([...readyPalettes]);
	});

	test("titles read like words", () => {
		expect(paletteTitle("clay-and-sage")).toBe("Clay and sage");
	});
});
