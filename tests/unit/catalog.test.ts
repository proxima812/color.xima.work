import { describe, expect, test } from "bun:test";
import colors from "@/data/colors.json";
import { buildCssSnippetMap } from "@/data/css-snippets";
import { picks } from "@/data/picks";
import { getCardTags, tagOrder } from "@/data/tags";

const classNames = colors.map((color) => color.className);
const snippets = buildCssSnippetMap(classNames);

describe("gradient catalog", () => {
	test("ids, names, class names and indexes are unique", () => {
		for (const key of ["id", "name", "className", "index"] as const) {
			expect(new Set(colors.map((color) => color[key])).size).toBe(colors.length);
		}
	});

	test("every gradient resolves to a real CSS rule in all web formats", () => {
		const broken = classNames.filter((className) => {
			const snippet = snippets[className];
			return [snippet.css, snippet.tailwind, snippet.react].some(
				(value) => !value || value.includes("not found"),
			);
		});
		expect(broken).toEqual([]);
	});

	test("Tailwind snippets contain no raw whitespace inside a utility", () => {
		const broken = classNames.filter((className) =>
			snippets[className].tailwind
				.split(" ")
				.some((utility) => utility.split("[").length !== utility.split("]").length),
		);
		expect(broken).toEqual([]);
	});

	test("every tag has at least one gradient", () => {
		const used = new Set(colors.flatMap((color) => getCardTags(color.name)));
		expect(tagOrder.filter((tag) => !used.has(tag))).toEqual([]);
	});

	test("picks only reference catalog gradients", () => {
		const known = new Set(classNames);
		const missing = picks.flatMap((pick) => pick.classNames.filter((name) => !known.has(name)));
		expect(missing).toEqual([]);
	});
});
