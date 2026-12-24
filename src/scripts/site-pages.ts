import {
	getCardsPath,
	getFavoritesPath,
	getGeneratorContrastPath,
	getGeneratorGradientPath,
	getGeneratorInstagramPath,
	getGeneratorMeshPath,
	getGeneratorPalettePath,
	getGeneratorPresetsPath,
	getGeneratorScalePath,
	getGeneratorThemePath,
	getMcpPath,
	getPalettesPath,
	getPantonePath,
} from "@/config";
import { meantWord } from "@/data/typos";

export interface SitePage {
	title: string;
	details: string;
	url: string;
	/** Words that mean this page. Never a color, a mood or a gradient name: those belong to the gradients. */
	keywords: string[];
}

const page = (title: string, url: string, details: string, keywords: string): SitePage => ({
	title,
	url,
	details,
	keywords: keywords.split(" "),
});

/** The tools of the site for the header search, the most wanted first. */
export const sitePages: SitePage[] = [
	page("Theme generator", getGeneratorThemePath(), "One brand color to a light and dark shadcn/ui theme", "theme shadcn shadcnui brand starter variables generator"),
	page("Palette generator", getGeneratorPalettePath(), "New color palettes, with locks and export", "palette scheme harmony generator coolors"),
	page("Gradient generator", getGeneratorGradientPath(), "Linear, radial, or conic, from your own colors", "gradient generator"),
	page("Mesh generator", getGeneratorMeshPath(), "Place color points on a canvas", "mesh gradient generator"),
	page("Tailwind scale", getGeneratorScalePath(), "One color to every shade from 50 to 950", "tailwind scale shades tints generator"),
	page("Contrast checker", getGeneratorContrastPath(), "WCAG contrast of text on a background", "contrast wcag accessibility a11y readable checker"),
	page("MCP for AI agents", getMcpPath(), "Use the site from Claude, Codex, Cursor, or VS Code", "mcp agent agents claude codex cursor vscode"),
	page("All gradients", getCardsPath(), "The full gallery, with search by word or color", "gradient gallery catalog cards"),
	page("Ready palettes", getPalettesPath(), "Curated palettes by business and mood", "palette ready"),
	page("Gradient text and blocks", getGeneratorPresetsPath(), "Any catalog gradient as text or as a block", "presets text gradient generator"),
	page("Instagram post", getGeneratorInstagramPath(), "A gradient at Instagram size, as a PNG", "instagram post generator"),
	page("Pantone Color of the Year", getPantonePath(), "Every year, with hex codes", "pantone"),
	page("Favorites", getFavoritesPath(), "What you saved in this browser", "favorites favourites saved"),
];

/** Words that may stand next to a keyword, as in "dark theme generator", but find no page alone. */
const FILLER = new Set("a an and ai app builder check code color colors colour colours create css dark for free from generate in light make maker my of online the tool ui with".split(" "));

const singular = (word: string) => (word.length > 3 ? word.replace(/s$/, "") : word);

/**
 * Pages a search asks for, best first. Every word has to fit, so "purple gradient" stays a search for
 * gradients. The start of a keyword counts from five letters: shorter ones, such as "pale", are often
 * words of their own.
 */
export function searchPages(query: string, limit = 3): SitePage[] {
	const words = query.toLowerCase().replace("/", "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
	const asked = words.filter((word) => !FILLER.has(word));
	if (asked.length === 0) return [];
	const fits = ({ keywords }: SitePage, word: string) =>
		keywords.some((keyword) => singular(keyword) === singular(word) || (word.length >= 5 && keyword.startsWith(word)));
	return sitePages.filter((entry) => asked.every((word) => fits(entry, word))).slice(0, limit);
}

const KEYWORDS = new Set(sitePages.flatMap(({ keywords }) => keywords));

/** Pages for a misspelled search: "contarst" is "contrast". Only for one that finds nothing as it is. */
export function guessPages(query: string, limit = 3): SitePage[] {
	const corrected = query.toLowerCase().replace(/[a-z]+/g, (word) => (FILLER.has(word) ? word : (meantWord(word, KEYWORDS) ?? word)));
	return corrected === query.toLowerCase() ? [] : searchPages(corrected, limit);
}
