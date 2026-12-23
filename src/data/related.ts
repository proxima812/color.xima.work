import type { ColorCardItem } from "./color-cards";
import { buildCssSnippetMap } from "./css-snippets";
import { extractRuleColors, gradientColorDistance } from "./gradient-colors";

const colorCache = new Map<string, string[]>();

/** Visible colors of a gradient as hex. Cached, because every detail page compares the whole catalog. */
export function getCardColors(className: string): string[] {
	let colors = colorCache.get(className);
	if (!colors) {
		colors = extractRuleColors(buildCssSnippetMap([className])[className].css);
		colorCache.set(className, colors);
	}
	return colors;
}

/** These only make sense next to their own kind: flags are flags, and see-through ones look like what is behind them. */
const APART = ["flag", "transparent"] as const;

/** The gradients that look most alike, from any collection. */
export function relatedCards(card: ColorCardItem, cards: readonly ColorCardItem[], limit = 6): ColorCardItem[] {
	const own = getCardColors(card.className);
	return cards
		.filter((other) => other.id !== card.id && APART.every((tag) => other.tags.includes(tag) === card.tags.includes(tag)))
		.map((other) => {
			const colors = getCardColors(other.className);
			// Both ways, so a gradient with many extra colors does not count as close.
			return { other, distance: gradientColorDistance(colors, own) + gradientColorDistance(own, colors) };
		})
		.sort((a, b) => a.distance - b.distance)
		.slice(0, limit)
		.map(({ other }) => other);
}
