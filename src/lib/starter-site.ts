import { createPalette, createRandom, formatTheme, hexToOklch, meshStyle, scatterMeshPoints, type Theme } from "@/lib/color";

export interface StarterFeature {
	title: string;
	text: string;
}

export interface StarterContact {
	headline: string;
	text: string;
	/** Button label. */
	action: string;
	/** An email address, or a link that starts with https:// or tel: */
	link: string;
}

export const STARTER_APPEARANCES = ["system", "light", "dark"] as const;
export type StarterAppearance = (typeof STARTER_APPEARANCES)[number];

export interface StarterSiteOptions {
	name: string;
	headline: string;
	tagline: string;
	/** Main button. It leads to the contact section, or to the steps when there is none. */
	action?: string;
	features: readonly StarterFeature[];
	/** What happens first, second and third. */
	steps?: readonly StarterFeature[];
	faq?: readonly { question: string; answer: string }[];
	contact?: StarterContact;
	theme: Theme;
	/** `system` follows the visitor's device. */
	appearance?: StarterAppearance;
	/** Corner radius in rem. */
	radius?: number;
	/** Declarations only, for example `background-image: ...;`. */
	heroBackground: string;
}

/**
 * The colors of a palette that blend well with the main one. Opposite hues turn brown where they meet, and near-black
 * makes a stain, so both stay out.
 */
function meshColors(primary: string, palette: readonly string[]): string[] {
	const hue = hexToOklch(primary).h;
	const darkest = [...palette].sort((a, b) => hexToOklch(a).l - hexToOklch(b).l)[0];
	return palette
		.filter((hex) => {
			const { l, c, h } = hexToOklch(hex);
			const apart = Math.abs(((h - hue + 540) % 360) - 180);
			// Pale tints and greys have too little color to spoil a blend.
			return hex !== darkest && l > 0.3 && (c < 0.06 || apart <= 100);
		})
		.slice(0, 6);
}

/** The default visual: a mesh from the palette, or from relatives of the brand color. Same seed, same mesh. */
export function starterBackground(primary: string, palette: readonly string[], seed: number): string {
	const related = meshColors(primary, palette);
	const colors = related.length > 1 ? related : createPalette(primary, "analogous", 5).slice(1);
	const style = meshStyle({ points: scatterMeshPoints(colors, createRandom(seed)), base: primary, spread: 60 });
	return `background-color: ${style.backgroundColor};\nbackground-image: ${style.backgroundImage};`;
}

function escapeHtml(value: string): string {
	return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function indent(value: string, spaces: number): string {
	return value.replace(/\n/g, `\n${" ".repeat(spaces)}`);
}

/** Only addresses that are safe to click; a bare email becomes `mailto:`. */
function contactHref(link: string): string {
	const value = link.trim();
	if (/^(https?:\/\/|mailto:|tel:)/i.test(value)) return value;
	if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(value)) return `mailto:${value}`;
	throw new Error(`"${link}" is not a contact link. Use an email address, https://... or tel:...`);
}

/**
 * A complete one-file landing page: no build step, no external requests, light and dark by system
 * setting unless one of them is chosen. The gradient sits in its own panel, never behind text, so any gradient stays readable.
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

	const { steps = [], faq = [], contact, appearance = "system" } = options;
	const nav = [
		["features", "Features"],
		...(steps.length ? [["steps", "How it works"]] : []),
		...(faq.length ? [["faq", "Questions"]] : []),
		...(contact ? [["contact", "Contact"]] : []),
	]
		.map(([id, label]) => `<a href="#${id}">${label}</a>`)
		.join("\n          ");
	const sections = [
		...(steps.length
			? [
					`      <section class="wrap" id="steps">
        <h2>How it works</h2>
        <ol>
${steps
	.map(
		({ title, text }) => `          <li>
            <h3>${escapeHtml(title)}</h3>
            <p>${escapeHtml(text)}</p>
          </li>`,
	)
	.join("\n")}
        </ol>
      </section>
`,
				]
			: []),
		...(faq.length
			? [
					`      <section class="wrap" id="faq">
        <h2>Questions</h2>
${faq
	.map(
		({ question, answer }) => `        <details>
          <summary>${escapeHtml(question)}</summary>
          <p>${escapeHtml(answer)}</p>
        </details>`,
	)
	.join("\n")}
      </section>
`,
				]
			: []),
		...(contact
			? [
					`      <section class="wrap" id="contact">
        <h2>${escapeHtml(contact.headline)}</h2>
        <p>${escapeHtml(contact.text)}</p>
        <a class="button" href="${escapeHtml(contactHref(contact.link))}">${escapeHtml(contact.action)}</a>
      </section>
`,
				]
			: []),
	].join("");
	const target = contact ? "contact" : steps.length ? "steps" : "features";

	return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${name}</title>
    <meta name="description" content="${escapeHtml(options.tagline)}" />
    <style>
      ${indent(formatTheme(options.theme, "css", { darkMode: "media", only: appearance === "system" ? undefined : appearance, radius: options.radius }), 6)}

      * { box-sizing: border-box; margin: 0; }
      body {
        background: var(--background);
        color: var(--foreground);
        font: 1rem/1.6 ui-sans-serif, system-ui, sans-serif;
      }
      .wrap { width: min(100% - 2.5rem, 64rem); margin-inline: auto; }
      a { color: var(--link); }
      :focus-visible { outline: 2px solid var(--ring); outline-offset: 3px; }
      header .wrap { display: flex; flex-wrap: wrap; gap: 0.5rem 1.5rem; align-items: center; justify-content: space-between; padding-block: 1.25rem; }
      header strong { font-size: 1.125rem; }
      nav { display: flex; flex-wrap: wrap; gap: 0.25rem 1.25rem; }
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
      section { scroll-margin-top: 1rem; }
      .features, #steps, #faq, #contact { padding-block: 3rem; }
      main { padding-bottom: 2rem; }
      h2 { font-size: 1.75rem; letter-spacing: -0.02em; }
      .features ul, #steps ol {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
        gap: 1.25rem;
        margin-top: 1.5rem;
        padding: 0;
        list-style: none;
      }
      .features li { padding: 1.5rem; border: 1px solid var(--border); border-radius: var(--radius); background: var(--card); }
      #steps ol { counter-reset: step; }
      #steps li { counter-increment: step; }
      #steps h3::before { content: counter(step) ". "; color: var(--link); }
      #steps p, .features p { margin-top: 0.5rem; color: var(--muted-foreground); }
      details { max-width: 48rem; border-bottom: 1px solid var(--border); padding-block: 1rem; }
      h2 + details { margin-top: 1rem; }
      summary { cursor: pointer; font-weight: 600; }
      details p { margin-top: 0.5rem; color: var(--muted-foreground); }
      #contact p { max-width: 55ch; margin-block: 0.75rem 1.5rem; color: var(--muted-foreground); }
      footer { border-top: 1px solid var(--border); padding-block: 1.5rem; color: var(--muted-foreground); font-size: 0.875rem; }
    </style>
  </head>
  <body>
    <header>
      <div class="wrap">
        <strong>${name}</strong>
        <nav aria-label="Main">
          ${nav}
        </nav>
      </div>
    </header>
    <main>
      <section class="hero wrap">
        <h1>${escapeHtml(options.headline)}</h1>
        <p>${escapeHtml(options.tagline)}</p>
        <a class="button" href="#${target}">${escapeHtml(options.action ?? contact?.action ?? "See how it works")}</a>
        <div class="visual" aria-hidden="true"></div>
      </section>
      <section class="features wrap" id="features">
        <h2>Features</h2>
        <ul>
${features}
        </ul>
      </section>
${sections}    </main>
    <footer>
      <div class="wrap">${name}</div>
    </footer>
  </body>
</html>
`;
}
