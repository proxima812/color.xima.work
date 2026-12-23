export interface CatalogItem {
	id: string;
	visibleId: string;
	name: string;
	description: string;
	tags: string[];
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
