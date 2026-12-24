import { getCollection } from "astro:content";
import type { APIRoute } from "astro";
import { getGradientPath } from "@/config";
import { buildColorCards, buildCssSnippetMap, describeGradient, extractRuleColors, picks } from "@/data";
import type { CatalogItem } from "@/scripts/catalog";

/** What both search UIs need. Fetched on demand, so no page carries it. */
export const GET: APIRoute = async () => {
	const cards = buildColorCards(await getCollection("colors"));
	const snippets = buildCssSnippetMap(cards.map((card) => card.className));
	const items: CatalogItem[] = cards.map((card) => {
		const colors = extractRuleColors(snippets[card.className].css);
		return {
			id: String(card.id),
			visibleId: String(card.id + 1),
			name: card.name,
			description: describeGradient(card.name, colors),
			tags: card.tags,
			tag: card.tags[0],
			picks: picks.filter((pick) => pick.classNames.includes(card.className)).map((pick) => pick.title),
			className: card.className,
			url: getGradientPath(card.slug),
			colors,
		};
	});
	return Response.json(items);
};
