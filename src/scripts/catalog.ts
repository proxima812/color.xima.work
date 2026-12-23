import type Fuse from "fuse.js";
import { rankGradients } from "@/data/search";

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
	/** Best first. Words are ranked like in the MCP server; typos and ids fall back to fuzzy matching. */
	search(query: string): CatalogItem[];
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
	return {
		items,
		search(query) {
			const ranked = rankGradients(items, { query, everyWord: true });
			return ranked.length ? ranked : fuse.search(query).map(({ item }) => item);
		},
	};
}
