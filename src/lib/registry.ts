import colors from "@/data/colors.json";
import { buildCssSnippetMap } from "@/data/css-snippets";
import { describeGradient } from "@/data/descriptions";
import { extractRuleColors } from "@/data/gradient-colors";
import { paletteTitle, readyPalettes } from "@/data/palettes";
import { getCardTags } from "@/data/tags";
import { createTheme, pickBrand, shadcnItem } from "@/lib/color";

/** The index lives next to the items, so no item can take its name. */
const INDEX_NAME = "registry";

export interface RegistryItem {
	$schema: string;
	name: string;
	type: string;
	title: string;
	description?: string;
	categories?: string[];
	docs?: string;
	css?: Record<string, Record<string, string>>;
	cssVars?: Record<string, Record<string, string>>;
}

/** `.name { a: b; }` as the object the registry wants. A `;` inside quotes belongs to the value. */
function toDeclarations(css: string): Record<string, string> {
	const body = css.slice(css.indexOf("{") + 1, css.lastIndexOf("}"));
	return Object.fromEntries(
		[...body.matchAll(/([\w-]+)\s*:\s*((?:"[^"]*"|[^;"])+);/g)].map(([, property, value]) => [
			property,
			value.replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")").trim(),
		]),
	);
}

/** Two items with one name would share an address, and one of them would silently disappear. */
export function assertUniqueNames(names: readonly string[]): void {
	const seen = new Set([INDEX_NAME]);
	for (const name of names) {
		if (seen.has(name)) throw new Error(`Two files want the address /r/${name}.json`);
		seen.add(name);
	}
}

/**
 * Every ready palette as a shadcn/ui theme and every gradient as a Tailwind v4 utility.
 * A utility, unlike a plain class, also works with variants (`hover:`, `md:`) and yields to other utilities.
 */
export function buildRegistryItems(): RegistryItem[] {
	const themes = readyPalettes.map(
		({ name, colors }): RegistryItem => shadcnItem(createTheme(pickBrand(colors), "tinted", colors), { name, title: paletteTitle(name) }),
	);
	const snippets = buildCssSnippetMap(colors.map(({ className }) => className));
	const gradients = colors.map(({ name, className }): RegistryItem => {
		const { css } = snippets[className];
		return {
			$schema: "https://ui.shadcn.com/schema/registry-item.json",
			name,
			type: "registry:item",
			title: name,
			// The second sentence is about the buttons on the page.
			description: describeGradient(name, extractRuleColors(css)).split(/(?<=\.) /)[0],
			categories: ["gradient", ...getCardTags(name)],
			docs: `Add the class \`${className}\` to any element.`,
			css: { [`@utility ${className}`]: toDeclarations(css) },
		};
	});
	const items = [...themes, ...gradients];
	assertUniqueNames(items.map(({ name }) => name));
	return items;
}

/** What `shadcn search` and the registry directory read: every item without its code. */
export function buildRegistryIndex(homepage: string) {
	return {
		$schema: "https://ui.shadcn.com/schema/registry.json",
		name: "xima",
		homepage,
		items: buildRegistryItems().map(({ name, type, title, description, categories }) => ({ name, type, title, description, categories })),
	};
}
