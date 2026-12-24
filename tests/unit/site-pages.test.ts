import { describe, expect, test } from "bun:test";
import colors from "@/data/colors.json";
import { guessPages, searchPages, sitePages } from "@/scripts/site-pages";

const first = (query: string) => searchPages(query)[0]?.url;

describe("pages in the header search", () => {
	test("the word for a tool finds it", () => {
		const expected = {
			theme: "/generator/theme/",
			themes: "/generator/theme/",
			shadcn: "/generator/theme/",
			"shadcn/ui": "/generator/theme/",
			"dark theme generator": "/generator/theme/",
			mcp: "/mcp/",
			"Claude Code": "/mcp/",
			claude: "/mcp/",
			contrast: "/generator/contrast/",
			"contrast checker": "/generator/contrast/",
			scale: "/generator/scale/",
			tailwind: "/generator/scale/",
			"tailwind colors": "/generator/scale/",
			mesh: "/generator/mesh/",
			"mesh gradient": "/generator/mesh/",
			"gradient text": "/generator/presets/",
			palette: "/generator/palette/",
			"color palette": "/generator/palette/",
			gradient: "/generator/gradient/",
			insta: "/generator/instagram/",
			instagram: "/generator/instagram/",
			pantone: "/pantone/",
			favorites: "/favorites/",
		};
		for (const [query, url] of Object.entries(expected)) expect(first(query), query).toBe(url);
		expect(searchPages("gradient").map(({ url }) => url)).toContain("/cards/");
	});

	test("color, mood and mixed searches find no page", () => {
		const queries =
			"red orange yellow green teal cyan blue indigo violet purple pink brown black white gray beige gold pale dark light neon pastel ocean sunset forest autumn retro grainy coffee christmas luxury glass aurora noise flag color colors #7c3aed the con sha gra";
		for (const query of [...queries.split(" "), "", " ", "dark green", "purple gradient", "blue mesh", "rgb(124 58 237)", "gradient of the day"]) {
			expect(searchPages(query), query).toEqual([]);
		}
	});

	test("no gradient loses its name to a page, families aside", () => {
		const words = new Set((colors as { name: string }[]).flatMap(({ name }) => name.split("-")));
		expect([...words].filter((word) => searchPages(word).length > 0)).toEqual(["mesh"]);
	});

	test("a slip in the word for a tool still finds it, and an ordinary word does not", () => {
		const expected = { contarst: "/generator/contrast/", contrst: "/generator/contrast/", palete: "/generator/palette/", pallette: "/generator/palette/", gradeint: "/generator/gradient/", gradiant: "/generator/gradient/", "tailwnd scale": "/generator/scale/", instagarm: "/generator/instagram/" };
		for (const [query, url] of Object.entries(expected)) {
			expect(searchPages(query), query).toEqual([]);
			expect(guessPages(query)[0]?.url, query).toBe(url);
		}
		const words = "contract contact content context present presents schema schedule curse cursed clause close agency agenda gallon galley pants plate planet palace pallet starts started checked shapes shares spades thyme there these harmonic saves sober favor code stale scare mints brands graduate gradual variable tailored";
		for (const word of [...words.split(" "), "", "#7c3aed", "purple gradeint"]) expect(guessPages(word), word).toEqual([]);
		for (const name of new Set(colors.flatMap(({ name }) => name.split("-")))) expect(guessPages(name), name).toEqual([]);
	});

	test("never more than asked, and every page has its own address", () => {
		expect(searchPages("generator").length).toBe(3);
		expect(new Set(sitePages.map(({ url }) => url)).size).toBe(sitePages.length);
	});
});
