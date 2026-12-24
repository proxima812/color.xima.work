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
		expect(first("brown").tag).toBe("earthy");
		expect(first("brown and cream").tag).toBe("earthy");
		expect(first("black and white").tag).toBe("muted");
		expect(searchPalettes({ query: "red and white" })).toEqual(searchPalettes({ query: "red" }));
		expect(searchPalettes({ query: "ocean" }).length).toBeGreaterThan(4);
		expect(searchPalettes({ mood: "vivid", colors: ["#e63946"] })[0].name).toBe("primary-school");
		expect(searchPalettes({})).toEqual([...readyPalettes]);
	});

	test("search understands businesses that no palette names", () => {
		const uses = (query: string) => searchPalettes({ query }).slice(0, 3).flatMap(({ picks, tag }) => [...picks, tag]);
		for (const [query, use] of [
			["barbershop", "luxury"],
			["yoga studio", "yoga"],
			["law firm website", "law"],
			["Dental clinic", "clinic"],
			["photographer portfolio", "portfolio"],
			["my coffee shop", "coffee"],
			["café", "cafe"],
			["wedding photographer", "wedding"],
			["minimalist blog", "blog"],
			["cozy bakery", "bakery"],
			["real estate", "real estate"],
			["synthwave", "cyberpunk"],
			["Valentine's day", "wedding"],
			["ice cream truck", "sweets"],
			["ski resort", "outdoor"],
		]) {
			expect(uses(query), query).toContain(use);
		}
		expect(searchPalettes({ query: "wedding photographer" })[0].picks).toContain("wedding");
		// The extra words help to search and are not shown.
		expect(searchPalettes({ query: "barbershop" })[0].picks).not.toContain("barbershop");
	});

	test("a word nobody knows, or another alphabet, finds nothing instead of everything", () => {
		for (const query of ["zzzz", "пекарня", "面包店"]) expect(searchPalettes({ query }), query).toEqual([]);
	});

	test("a slip in a longer word still finds the palettes", () => {
		for (const [typo, word] of Object.entries({ bakry: "bakery", bkaery: "bakery", resturant: "restaurant", weding: "wedding", cofee: "coffee", jewlery: "jewelry", lavendar: "lavender", "my bakry shop": "bakery", palete: "palette" })) {
			const found = searchPalettes({ query: typo });
			expect(found.length, typo).toBeGreaterThan(0);
			expect(found, typo).toEqual(searchPalettes({ query: word }));
		}
	});

	test("ordinary words that no palette fits still find nothing", () => {
		const words =
			"message shopping layer plates planets pants topic garbage neural screaming violent widow concept burner lather latter steam string strong country county counter market maker matter number single signal system subject winner table button people picture answer question machine river monday chapter engine vantage medication";
		for (const word of words.split(" ")) expect(searchPalettes({ query: word }).map(({ name }) => name), word).toEqual([]);
	});

	test("titles read like words", () => {
		expect(paletteTitle("clay-and-sage")).toBe("Clay and sage");
	});
});
