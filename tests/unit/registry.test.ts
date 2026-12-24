import { describe, expect, test } from "bun:test";
import { compile } from "tailwindcss";
import { z } from "zod";
import colors from "@/data/colors.json";
import { getGradientsCssText } from "@/data/css-snippets";
import { readyPalettes } from "@/data/palettes";
import { assertUniqueNames, buildRegistryIndex, buildRegistryItems } from "@/lib/registry";

const items = buildRegistryItems();
const gradients = items.filter(({ type }) => type === "registry:item");
const index = buildRegistryIndex("https://color.xima.work");

/** The parts of https://ui.shadcn.com/schema/registry-item.json that these items use. */
const itemSchema = z.strictObject({
	$schema: z.literal("https://ui.shadcn.com/schema/registry-item.json"),
	name: z.string().regex(/^[a-z0-9-]+$/),
	type: z.enum(["registry:theme", "registry:item"]),
	title: z.string().min(1),
	description: z.string().min(1).optional(),
	categories: z.array(z.string()).optional(),
	docs: z.string().optional(),
	css: z.record(z.string(), z.record(z.string(), z.string().min(1))).optional(),
	cssVars: z.record(z.enum(["light", "dark"]), z.record(z.string(), z.string())).optional(),
});

/** Every flat `.name { ... }` rule in compiled CSS, with the spacing evened out. */
function rules(css: string): Map<string, string> {
	const found = [...css.matchAll(/\.([a-z0-9-]+)\s*\{((?:"[^"]*"|[^"}])*)\}/g)];
	const even = (body: string) => body.replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")").trim();
	expect(new Set(found.map(([, name]) => name)).size).toBe(found.length);
	return new Map(found.map(([, name, body]) => [name, even(body)]));
}

describe("shadcn registry", () => {
	test("has every gradient and every palette, each valid", () => {
		expect(gradients.map(({ name }) => name)).toEqual(colors.map(({ name }) => name));
		expect(items).toHaveLength(colors.length + readyPalettes.length);
		for (const item of items) itemSchema.parse(item);
	});

	test("Tailwind turns every item into exactly the rule from gradients.css", async () => {
		const css = gradients
			.flatMap((item) => Object.entries(item.css!))
			.map(([rule, body]) => `${rule} { ${Object.entries(body).map(([property, value]) => `${property}: ${value};`).join(" ")} }`);
		const installed = rules((await compile(`@tailwind utilities; ${css.join("\n")}`)).build(colors.map(({ className }) => className)));
		const original = rules((await compile(getGradientsCssText())).build([]));
		for (const { className } of colors) {
			expect(original.get(className), className).toBeTruthy();
			expect(installed.get(className), className).toBe(original.get(className)!);
		}
	});

	test("no gradient shares an address with a palette or the index", () => {
		const names = items.map(({ name }) => name);
		expect(() => assertUniqueNames(names)).not.toThrow();
		expect(() => assertUniqueNames([...names, readyPalettes[0].name])).toThrow(`/r/${readyPalettes[0].name}.json`);
		expect(() => assertUniqueNames(["registry"])).toThrow("/r/registry.json");
	});

	test("the index lists every item without its code", () => {
		expect(index).toMatchObject({ $schema: "https://ui.shadcn.com/schema/registry.json", name: "xima", homepage: "https://color.xima.work" });
		expect(index.items.map(({ name }) => name)).toEqual(items.map(({ name }) => name));
		for (const item of index.items) expect(Object.keys(item)).not.toContain("css");
	});
});
