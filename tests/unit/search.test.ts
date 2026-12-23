import { describe, expect, test } from "bun:test";
import { rankGradients } from "@/data/search";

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

	test("everyWord drops partial matches only when a full match exists", () => {
		expect(names({ query: "red buttons" })[0]).toBe("glow-two");
		expect(names({ query: "glow ocean" })).not.toHaveLength(1);
		expect(names({ query: "glow red", everyWord: true })).toEqual(["glow-two"]);
		expect(names({ query: "glow ocean", everyWord: true }).length).toBeGreaterThan(1);
	});

	test("tone, tag and nonsense", () => {
		expect(names({ query: "dark green", everyWord: true })).toEqual(["glow-three"]);
		expect(names({ tag: "mesh" })).toEqual(["mesh-ocean"]);
		expect(names({ query: "zzz" })).toEqual([]);
	});
});
