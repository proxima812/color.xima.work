import { loadIndex, type CatalogIndex } from "@/scripts/catalog";

interface PickerSearch {
	input: HTMLInputElement;
	/** Buttons in catalog order. */
	options: HTMLElement[];
	count: HTMLElement;
	empty: HTMLElement;
}

/** The gallery's search for a list of gradients to pick from: words, moods and colors, best match first. */
export function searchPicker({ input, options, count, empty }: PickerSearch): void {
	const list = options[0]?.parentElement;
	const emptyText = empty.textContent;
	let index: CatalogIndex | null = null;

	function show(visible: HTMLElement[], message = emptyText) {
		const shown = new Set(visible);
		for (const option of options) option.hidden = !shown.has(option);
		list?.prepend(...visible);
		list?.scrollTo({ top: 0 });
		count.textContent = String(visible.length);
		empty.textContent = message;
		empty.classList.toggle("hidden", visible.length > 0);
	}

	async function search() {
		const query = input.value.trim();
		if (!query) return show(options);
		try {
			index ??= await loadIndex();
		} catch {
			return show([], "Search could not load. Check your connection and try again.");
		}
		// Typing went on while the index was loading; that later call shows the result.
		if (query !== input.value.trim()) return;
		const position = new Map(index.items.map((item, at) => [item, at]));
		show(index.search(query).map((item) => options[position.get(item)!]));
	}

	input.addEventListener("input", () => void search());
}
