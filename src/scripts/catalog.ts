import type Fuse from "fuse.js";
import { gradientColorDistance } from "@/data/gradient-colors";
import { rankGradients } from "@/data/search";
import { toHex } from "@/lib/color";

export interface CatalogItem {
	id: string;
	visibleId: string;
	name: string;
	description: string;
	tags: string[];
	/** The main tag, and the picks this gradient is in. Both count in search. */
	tag: string;
	picks: string[];
	className: string;
	url: string;
	/** Visible colors as hex, for search by color. */
	colors: string[];
}

export type CardSnippets = Record<string, { css: string; tailwind: string }>;

/** Fetches once per page. A failure is forgotten, so the next call tries again. */
function once<T>(url: string): () => Promise<T> {
	let pending: Promise<T> | null = null;
	return () => {
		// ui-craft-detect-ignore-next-line: the failure goes to the caller, and each caller shows it.
		pending ??= fetch(url)
			.then((response) => {
				if (!response.ok) throw new Error(`${url} answered ${response.status}`);
				return response.json() as Promise<T>;
			})
			.catch((error) => {
				pending = null;
				throw error;
			});
		return pending;
	};
}

export const loadCatalog = once<CatalogItem[]>("/data/catalog.json");
export const loadSnippets = once<CardSnippets>("/data/snippets.json");

export interface CatalogIndex {
	items: CatalogItem[];
	/** Best first. A color such as #7c3aed puts the closest gradients first. Words are ranked like in the MCP server; typos and ids fall back to fuzzy matching. */
	search(query: string): CatalogItem[];
	/** False when `search` could only guess at the spelling. */
	knows(query: string): boolean;
}

/** A color typed into a search box, such as #7c3aed or rgb(124 58 237). Words stay a text search. */
export function typedColor(term: string): string | null {
	return /^(#|rgb|hsl|oklch)/i.test(term) ? toHex(term) : null;
}

export async function loadIndex(): Promise<CatalogIndex> {
	const [items, { default: FuseSearch }] = await Promise.all([loadCatalog(), import("fuse.js")]);
	const fuse: Fuse<CatalogItem> = new FuseSearch(items, {
		ignoreLocation: true,
		threshold: 0.36,
		keys: [
			{ name: "name", weight: 0.46 },
			{ name: "description", weight: 0.24 },
			{ name: "tags", weight: 0.18 },
			{ name: "className", weight: 0.08 },
			{ name: "visibleId", weight: 0.04 },
		],
	});
	const rank = (query: string) => rankGradients(items, { query, everyWord: true });
	return {
		items,
		knows: (query) => Boolean(typedColor(query)) || rank(query).length > 0,
		search(query) {
			const color = typedColor(query);
			if (color) {
				const distance = new Map(items.map((item) => [item, gradientColorDistance(item.colors, [color])]));
				return items.toSorted((a, b) => distance.get(a)! - distance.get(b)!);
			}
			const ranked = rank(query);
			return ranked.length ? ranked : fuse.search(query).map(({ item }) => item);
		},
	};
}
