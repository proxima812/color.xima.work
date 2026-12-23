import { createHighlighter, type Highlighter } from "shiki";

/**
 * One Shiki highlighter for the whole build. `codeToHtml()` re-resolves themes and
 * languages on every call, which is measurable once six formats are rendered on each
 * of the 388 detail pages.
 */
let highlighterPromise: Promise<Highlighter> | null = null;

export async function highlightSnippet(code: string, lang: string): Promise<string> {
	highlighterPromise ??= createHighlighter({
		themes: ["github-light", "github-dark"],
		langs: ["css", "scss", "html", "js", "swift", "dart"],
	});
	const highlighter = await highlighterPromise;
	return highlighter.codeToHtml(code, {
		lang,
		themes: { light: "github-light", dark: "github-dark" },
		defaultColor: false,
	});
}
