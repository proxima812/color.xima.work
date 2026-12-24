import { describe, expect, test } from "bun:test";
import { compile } from "tailwindcss";
import colors from "@/data/colors.json";
import { buildCssSnippetMap } from "@/data/css-snippets";
import { colorWord, describeGradient } from "@/data/descriptions";
import { extractRuleColors } from "@/data/gradient-colors";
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

	test("the class is always `radial-` and the name, also in the CONTRIBUTING.md example", async () => {
		// llms.txt promises this to agents, so they can write a class they have not looked up.
		expect(colors.filter(({ id, name, className }) => id !== name || className !== `radial-${name}`)).toEqual([]);
		const guide = await Bun.file("CONTRIBUTING.md").text();
		const example = JSON.parse(guide.match(/```json\n([^`]+)```/)![1]);
		expect(example.id).toBe(example.name);
		expect(example.className).toBe(`radial-${example.name}`);
		expect(guide.match(/```css\n\s*\.([\w-]+) \{/)![1]).toBe(example.className);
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

	test("Tailwind snippets fit inside a class attribute", () => {
		expect(classNames.filter((className) => /["'<>]/.test(snippets[className].tailwind))).toEqual([]);
	});

	test("Tailwind itself understands every class in the snippets", async () => {
		const compiler = await compile("@layer theme, utilities; @tailwind utilities;");
		const classes = [...new Set(classNames.flatMap((className) => snippets[className].tailwind.split(" ")))];
		let before = compiler.build([]);
		const ignored = classes.filter((name) => {
			const after = compiler.build([name]);
			const grew = after.length > before.length;
			before = after;
			return !grew;
		});
		expect(ignored).toEqual([]);
		// Inside url() Tailwind keeps underscores, so a space written as one would break the address.
		expect(before).not.toMatch(/url\([^)]*svg_/);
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

	test("flags have the right bands in the right direction", () => {
		const css = (name: string) => snippets[`radial-flag-${name}`].css.replace(/\s+/g, " ");
		// These seven were wrong once: a missing hoist band, border line, disc or cross, or a turned flag.
		expect(css("benin")).toContain("linear-gradient(90deg, #008751 40%, transparent 40%), linear-gradient(180deg, #FCD116 50%, #E8122D 50%)");
		expect(css("guinea-bissau")).toContain("linear-gradient(90deg, #CE1126 33.333%, transparent 33.333%), linear-gradient(180deg, #FCD116 50%");
		expect(css("madagascar")).toContain("linear-gradient(90deg, #FFFFFF 33.333%, transparent 33.333%), linear-gradient(180deg, #FC3D32 50%");
		expect(css("cameroon")).toContain("linear-gradient(90deg, #007A5E 33.333%, #CE1126 33.333% 66.667%, #FCD116 66.667%)");
		expect(css("botswana")).toMatch(/#6DA9D2 [^,]+, #FFFFFF [^,]+, #000000 [^,]+, #FFFFFF [^,]+, #6DA9D2/);
		expect(css("niger")).toContain("radial-gradient(circle");
		expect(css("georgia").match(/#FF0000, #FF0000/g)).toHaveLength(10);
	});

	test("every gradient in the stylesheet is listed in colors.json", async () => {
		const css = await Bun.file("src/styles/gradients.css").text();
		const rules = [...css.matchAll(/^\s*\.([\w-]+)\s*\{/gm)].map((match) => match[1]);
		expect(rules.length).toBeGreaterThan(300);
		expect(rules.filter((name) => !classNames.includes(name))).toEqual([]);
	});

	test("no gradient with a border repeats under it", () => {
		// By default the background starts inside the border, so the far edge shows a line of the first color.
		const lined = classNames.filter((className) => {
			const { css } = snippets[className];
			return /\bborder\s*:/.test(css) && !css.includes("background-origin: border-box");
		});
		expect(lined).toEqual([]);
	});
});

describe("descriptions", () => {
	test("name the colors that are really there", () => {
		const words = ["#ef4444", "#fda4af", "#f97316", "#8b4513", "#f5deb3", "#facc15", "#22c55e", "#3b82f6", "#a855f7", "#808080", "#0a0a0a", "#fafafa"].map(colorWord);
		expect(words).toEqual(["red", "pink", "orange", "brown", "beige", "yellow", "green", "blue", "purple", "gray", "black", "white"]);
		expect(describeGradient("linear-sky-tilt", ["#eff6ff", "#93c5fd", "#2563eb"])).toStartWith("Blue and white linear gradient.");
		expect(describeGradient("flag-slovenia", ["#ffffff", "#0000ff", "#ff0000"])).toStartWith("Gradient in the colors of the Slovenia flag: white, blue, and red.");
	});

	test("fit a search result for every gradient", () => {
		for (const { name, className } of colors) {
			const description = describeGradient(name, extractRuleColors(snippets[className].css));
			expect(description.length, name).toBeLessThanOrEqual(160);
			expect(description, name).toMatch(/^[A-Z].+\. Copy it as/);
			expect(description, name).not.toMatch(/undefined|  |(\b\w+) \1\b/);
		}
	});
});
