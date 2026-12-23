import { getCollection } from "astro:content";
import type { APIRoute } from "astro";
import { getGradientPath } from "@/config";
import { buildColorCards, buildCssSnippetMap, extractRuleColors } from "@/data";
import type { CatalogItem } from "@/scripts/catalog";

/** What both search UIs need. Fetched on demand, so no page carries it. */
export const GET: APIRoute = async () => {
	const cards = buildColorCards(await getCollection("colors"));
	const snippets = buildCssSnippetMap(cards.map((card) => card.className));
	const items: CatalogItem[] = cards.map((card) => ({
		id: String(card.id),
		visibleId: String(card.id + 1),
		name: card.name,
		description: card.description,
		tags: card.tags,
		className: card.className,
		url: getGradientPath(card.slug),
		colors: extractRuleColors(snippets[card.className].css),
	}));
	return Response.json(items);
};
