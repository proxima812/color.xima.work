import colors from "@/data/colors.json";
import { buildCssSnippetMap, type CssSnippetFormats } from "@/data/css-snippets";
import { describeGradient } from "@/data/descriptions";
import { extractRuleColors } from "@/data/gradient-colors";
import { picks } from "@/data/picks";
import { rankGradients, type GradientSearch } from "@/data/search";
import { getCardTags, tagOrder, type TagId } from "@/data/tags";
import { describeTextOn } from "@/data/thumbs";
// Bundled as text, so the published single file needs no stylesheet next to it.
import * as gradientsCssModule from "@/styles/gradients.css" with { type: "text" };

const gradientsCss = (gradientsCssModule as unknown as { default: string }).default;

/** Where preview links point. Set COLOR_XIMA_URL=http://localhost:4321 to open them on a local copy of the site. */
export const SITE_URL = (process.env.COLOR_XIMA_URL || "https://color.xima.work").replace(/\/+$/, "");

export interface CatalogGradient {
	name: string;
	className: string;
	tag: TagId;
	/** Titles of the hand-made picks that include this gradient. */
	picks: string[];
	description: string;
	colors: string[];
	url: string;
	/** Whether black or white text reads on it. */
	textOn?: string;
	snippets: CssSnippetFormats;
}

const snippets = buildCssSnippetMap(
	colors.map((color) => color.className),
	gradientsCss,
);

export const catalog: CatalogGradient[] = [...colors]
	.sort((a, b) => a.index - b.index)
	.map(({ name, className }) => ({
		name,
		className,
		tag: getCardTags(name)[0],
		picks: picks.filter((pick) => pick.classNames.includes(className)).map((pick) => pick.title),
		description: describeGradient(name, extractRuleColors(snippets[className].css)),
		colors: extractRuleColors(snippets[className].css),
		url: `${SITE_URL}/gradient/${name}/`,
		get textOn() {
			return describeTextOn(className);
		},
		snippets: snippets[className],
	}));

const byName = new Map(catalog.flatMap((item) => [[item.name, item], [item.className, item]] as const));

/** `hint` ends the error for an unknown name: where to look for real ones. */
export function getGradient(name: string, hint = "Use search_gradients to find names."): CatalogGradient {
	const key = name.trim().toLowerCase().replace(/^\./, "").replace(/[\s_]+/g, "-");
	const found = byName.get(key);
	if (found) return found;
	const similar = searchCatalog({ query: key.replace(/-/g, " "), limit: 5 }).map((item) => item.name);
	throw new Error(
		`No gradient is called "${name}".${similar.length ? ` Similar: ${similar.join(", ")}.` : ""} ${hint}`,
	);
}

/** At most `limit` gradients, best first. See {@link rankGradients}. */
export function searchCatalog({ limit = 8, ...search }: GradientSearch & { limit?: number }): CatalogGradient[] {
	return rankGradients(catalog, search).slice(0, limit);
}

export function listCollections(): { tag: TagId; count: number; example: string }[] {
	return tagOrder.map((tag) => {
		const items = catalog.filter((item) => item.tag === tag);
		return { tag, count: items.length, example: items[Math.floor(items.length / 2)]?.name ?? "" };
	});
}
