import { describe, expect, test } from "bun:test";
import { rankGradients } from "@/data/search";
import { searchCatalog } from "../../mcp/catalog";

const gradient = (name: string, colors: string[], picks: string[] = []) => ({ name, tag: name.split("-")[0], colors, picks });
const items = [
	gradient("linear-one", ["#1e40af", "#0891b2"]),
	gradient("mesh-ocean", ["#7c2d12", "#ea580c"]),
	gradient("glow-two", ["#dc2626", "#f97316"], ["Buttons & badges"]),
	gradient("glow-three", ["#052e16", "#14532d"]),
];
const names = (search: Parameters<typeof rankGradients>[1]) => rankGradients(items, search).map((item) => item.name);

describe("gradient search", () => {
	test("a mood word finds its colors, and the name still comes first", () => {
		expect(names({ query: "ocean" })).toEqual(["mesh-ocean", "linear-one"]);
		expect(names({ query: "sunset" })).toContain("glow-two");
		expect(names({ query: "sunset" })).not.toContain("linear-one");
	});

	test("words nobody put in a name lead to gradients that fit them", () => {
		const first = (query: string) => searchCatalog({ query })[0];
		expect(first("grainy blue").name).toBe("noise-overlay-blue");
		expect(first("coffee shop").name).toContain("espresso");
		expect(first("frosted").name).toMatch(/glass|frost/);
		expect(first("holographic").name).toMatch(/opaline|prism|pearl/);
		// A gradient that is really called so stays first.
		expect(first("aurora").name).toContain("aurora");
		for (const query of ["autumn", "winter", "summer", "spring", "halloween", "christmas", "love", "retro", "luxury", "minimal", "wedding", "synthwave"]) {
			expect(first(query)?.tag, query).toBeString();
			expect(first(query).tag, query).not.toBe("flag");
		}
	});

	test("two colors mean both together, and beige is not yellow", () => {
		const best = (query: string) => searchCatalog({ query })[0];
		expect(best("blue and orange").name).toBe("mesh-neo-peachlight");
		expect(best("purple and yellow").name).toBe("glow-solar-lilac");
		for (const query of ["green to blue", "red and blue", "pink and green"]) expect(best(query).tag, query).not.toBe("flag");
		expect(best("beige").name).toContain("linen");
	});

	test("everyWord drops partial matches only when a full match exists", () => {
		expect(names({ query: "red buttons" })[0]).toBe("glow-two");
		expect(names({ query: "glow ocean" })).not.toHaveLength(1);
		expect(names({ query: "glow red", everyWord: true })).toEqual(["glow-two"]);
		expect(names({ query: "glow ocean", everyWord: true }).length).toBeGreaterThan(1);
	});

	test("a named color counts more than another word, and flags wait until they are asked for", () => {
		const more = [
			gradient("glow-aurora", ["#10b981", "#34d399"]),
			gradient("linear-plum", ["#7e22ce", "#a855f7"]),
			gradient("flag-france", ["#7e22ce", "#7e22ce"]),
			gradient("mesh-aurora", ["#9333ea", "#c084fc"]),
		];
		const ranked = (search: Parameters<typeof rankGradients>[1]) => rankGradients(more, search).map((item) => item.name);
		expect(ranked({ query: "purple aurora" }).slice(0, 2)).toEqual(["mesh-aurora", "linear-plum"]);
		expect(ranked({ query: "purple" }).at(-1)).toBe("flag-france");
		expect(ranked({ colors: ["#7e22ce"] })[0]).toBe("linear-plum");
		expect(ranked({ query: "purple flag" })[0]).toBe("flag-france");
	});

	test("tone, tag and nonsense", () => {
		expect(names({ query: "dark green", everyWord: true })).toEqual(["glow-three"]);
		expect(names({ tag: "mesh" })).toEqual(["mesh-ocean"]);
		expect(names({ query: "zzz" })).toEqual([]);
		for (const query of ["constructor", "toString", "__proto__", "hasOwnProperty"]) expect(names({ query }), query).toEqual([]);
		expect(names({ query: "constructor buttons" })).toEqual(["glow-two"]);
	});
});
