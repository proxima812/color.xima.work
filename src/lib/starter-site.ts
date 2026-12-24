import { createPalette, createRandom, formatTheme, meshStyle, scatterMeshPoints, type Theme } from "@/lib/color";

export interface StarterFeature {
	title: string;
	text: string;
}

export interface StarterSiteOptions {
	name: string;
	headline: string;
	tagline: string;
	action: string;
	features: readonly StarterFeature[];
	theme: Theme;
	/** Corner radius in rem. */
	radius?: number;
	/** Declarations only, for example `background-image: ...;`. */
	heroBackground: string;
}

/** The default visual: a mesh from the palette, or from relatives of the brand color. Same seed, same mesh. */
export function starterBackground(primary: string, palette: readonly string[], seed: number): string {
	const colors = palette.length ? palette.slice(0, 6) : createPalette(primary, "analogous", 5).slice(1);
	const style = meshStyle({ points: scatterMeshPoints(colors, createRandom(seed)), base: primary, spread: 60 });
	return `background-color: ${style.backgroundColor};\nbackground-image: ${style.backgroundImage};`;
}

function escapeHtml(value: string): string {
	return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function indent(value: string, spaces: number): string {
	return value.replace(/\n/g, `\n${" ".repeat(spaces)}`);
}

/**
 * A complete one-file landing page: no build step, no external requests, light and dark by system
 * setting. The gradient sits in its own panel, never behind text, so any gradient stays readable.
 */
export function createStarterSite(options: StarterSiteOptions): string {
	const name = escapeHtml(options.name);
	const features = options.features
		.map(
			({ title, text }) => `        <li>
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(text)}</p>
        </li>`,
		)
		.join("\n");

	return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${name}</title>
    <meta name="description" content="${escapeHtml(options.tagline)}" />
    <style>
      ${indent(formatTheme(options.theme, "css", { darkMode: "media", radius: options.radius }), 6)}

      * { box-sizing: border-box; margin: 0; }
      body {
        background: var(--background);
        color: var(--foreground);
        font: 1rem/1.6 ui-sans-serif, system-ui, sans-serif;
      }
      .wrap { width: min(100% - 2.5rem, 64rem); margin-inline: auto; }
      a { color: var(--link); }
      :focus-visible { outline: 2px solid var(--ring); outline-offset: 3px; }
      header .wrap { display: flex; align-items: center; justify-content: space-between; padding-block: 1.25rem; }
      header strong { font-size: 1.125rem; }
      .hero { padding-block: clamp(3rem, 9vw, 6rem) 3rem; }
      h1 { max-width: 18ch; font-size: clamp(2.5rem, 7vw, 4.5rem); line-height: 1.05; letter-spacing: -0.03em; text-wrap: balance; }
      .hero p { max-width: 55ch; margin-block: 1.25rem 2rem; color: var(--muted-foreground); font-size: 1.125rem; }
      .button {
        display: inline-block;
        padding: 0.75rem 1.25rem;
        border-radius: var(--radius);
        background: var(--primary);
        color: var(--primary-foreground);
        font-weight: 600;
        text-decoration: none;
      }
      .button:hover { opacity: 0.9; }
      .visual {
        height: clamp(14rem, 40vw, 26rem);
        margin-top: 3rem;
        border-radius: calc(var(--radius) * 1.5);
        ${indent(options.heroBackground, 8)}
      }
      .features { padding-block: 3rem 5rem; }
      h2 { font-size: 1.75rem; letter-spacing: -0.02em; }
      .features ul {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
        gap: 1.25rem;
        margin-top: 1.5rem;
        padding: 0;
        list-style: none;
      }
      .features li { padding: 1.5rem; border: 1px solid var(--border); border-radius: var(--radius); background: var(--card); }
      .features p { margin-top: 0.5rem; color: var(--muted-foreground); }
      footer { border-top: 1px solid var(--border); padding-block: 1.5rem; color: var(--muted-foreground); font-size: 0.875rem; }
    </style>
  </head>
  <body>
    <header>
      <div class="wrap">
        <strong>${name}</strong>
        <nav aria-label="Main"><a href="#features">Features</a></nav>
      </div>
    </header>
    <main>
      <section class="hero wrap">
        <h1>${escapeHtml(options.headline)}</h1>
        <p>${escapeHtml(options.tagline)}</p>
        <a class="button" href="#features">${escapeHtml(options.action)}</a>
        <div class="visual" aria-hidden="true"></div>
      </section>
      <section class="features wrap" id="features">
        <h2>Features</h2>
        <ul>
${features}
        </ul>
      </section>
    </main>
    <footer>
      <div class="wrap">${name}</div>
    </footer>
  </body>
</html>
`;
}
