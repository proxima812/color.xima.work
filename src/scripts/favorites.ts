const GRADIENTS_KEY = "xima:favorites";
const PALETTES_KEY = "xima:palettes";
export const FAVORITES_EVENT = "xima:favorites-changed";

export interface FavoritesChangedDetail {
	/** A gradient slug, or an encoded palette such as `1a1a40-d62728`. */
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
const PALETTE = /^[0-9a-f]{6}(-[0-9a-f]{6})+$/;

/** Saved palettes in the form their link uses, oldest first. */
export const getSavedPalettes = () => readList(PALETTES_KEY).filter((palette) => PALETTE.test(palette));
export const isPaletteSaved = (palette: string) => getSavedPalettes().includes(palette);
export const togglePalette = (palette: string) => toggle(PALETTES_KEY, palette);
