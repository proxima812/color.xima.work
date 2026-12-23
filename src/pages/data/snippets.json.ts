import { getCollection } from "astro:content";
import type { APIRoute } from "astro";
import { buildColorCards, buildCssSnippetMap } from "@/data";
import type { CardSnippets } from "@/scripts/catalog";

/** The code behind the copy buttons on gradient cards, by class name. */
export const GET: APIRoute = async () => {
	const cards = buildColorCards(await getCollection("colors"));
	const snippets: CardSnippets = {};
	for (const [className, { css, tailwind }] of Object.entries(buildCssSnippetMap(cards.map((card) => card.className)))) {
		snippets[className] = { css, tailwind };
	}
	return Response.json(snippets);
};
