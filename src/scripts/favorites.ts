const GRADIENTS_KEY = "xima:favorites";
const PALETTES_KEY = "xima:palettes";
const CUSTOM_KEY = "xima:custom-gradients";
export const FAVORITES_EVENT = "xima:favorites-changed";

export interface FavoritesChangedDetail {
	/** A gradient slug, an encoded palette such as `1a1a40-d62728`, or a custom gradient. */
	slug: string;
	favorited: boolean;
}

/** Returns `[]` on any error (private mode, corrupt JSON, etc). */
function readList(key: string): string[] {
	try {
		const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
		return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
	} catch {
		return [];
	}
}

/** Flips membership of `value`, persists it, dispatches `FAVORITES_EVENT` on `window`, and returns the new state. */
function toggle(key: string, value: string): boolean {
	const list = readList(key);
	const favorited = !list.includes(value);
	try {
		localStorage.setItem(key, JSON.stringify(favorited ? [...list, value] : list.filter((item) => item !== value)));
	} catch {}
	window.dispatchEvent(
		new CustomEvent<FavoritesChangedDetail>(FAVORITES_EVENT, { detail: { slug: value, favorited } }),
	);
	return favorited;
}

export const getFavoriteSlugs = () => readList(GRADIENTS_KEY);
export const isFavorite = (slug: string) => getFavoriteSlugs().includes(slug);
export const toggleFavorite = (slug: string) => toggle(GRADIENTS_KEY, slug);

/** Checked here, not with the color engine: the header loads this file on every page. */
const PALETTE = /^[0-9a-f]{6}(-[0-9a-f]{6})+(&color=[0-9a-f]{6})?$/;
/** A saved palette without its main color. */
export const paletteCode = (saved: string) => saved.split("&")[0];

/** Saved palettes in the form their link uses, `1a1a40-d62728&color=d62728`, oldest first. The main color may be absent. */
export const getSavedPalettes = () => readList(PALETTES_KEY).filter((palette) => PALETTE.test(palette));
export const isPaletteSaved = (palette: string) => getSavedPalettes().some((saved) => paletteCode(saved) === palette);
/** The same colors are one palette, whichever of them leads. */
export const togglePalette = (palette: string, lead: string | null = null) =>
	toggle(
		PALETTES_KEY,
		getSavedPalettes().find((saved) => paletteCode(saved) === palette) ?? `${palette}${lead ? `&color=${lead.slice(1)}` : ""}`,
	);

const CUSTOM = /^(gradient|mesh)\?[\w=&.%-]+$/;

/** Gradients built in a generator, as the end of their link: `mesh?base=...`. Oldest first. */
export const getSavedGradients = () => readList(CUSTOM_KEY).filter((link) => CUSTOM.test(link));
export const toggleGradient = (link: string) => toggle(CUSTOM_KEY, link);

/** Keeps a Save button in step with the gradient on screen. Call the result after every change. */
export function linkSaveButton(button: HTMLButtonElement, currentLink: () => string): () => void {
	const label = button.querySelector("[data-save-label]")!;
	const show = () => {
		const saved = getSavedGradients().includes(currentLink());
		button.setAttribute("aria-pressed", String(saved));
		label.textContent = saved ? "Saved" : "Save";
	};
	button.addEventListener("click", () => {
		toggleGradient(currentLink());
		show();
	});
	return show;
}
