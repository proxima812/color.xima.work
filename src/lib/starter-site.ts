import { createPalette, createRandom, formatTheme, hexToOklch, maxChroma, meshStyle, normalizeHue, oklchToHex, scatterMeshPoints, type Theme } from "@/lib/color";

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
	/** Main button. It leads to the contact section, without one to the steps, and without both to the features. */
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

/** From here on a color is light: darker relatives of it are brown and olive, and make a dirty picture. */
const LIGHT = 0.74;
/** Below this a color is a gray and has no relatives by hue. */
const GRAY = 0.03;

/**
 * The colors of a palette that blend well with the main one. Opposite hues turn brown where they meet, and near-black
 * makes a stain, so both stay out. A light main color takes only light company.
 */
function meshColors(primary: string, palette: readonly string[]): string[] {
	const main = hexToOklch(primary);
	const darkest = [...palette].sort((a, b) => hexToOklch(a).l - hexToOklch(b).l)[0];
	return palette
		.filter((hex) => {
			const { l, c, h } = hexToOklch(hex);
			const apart = Math.abs(((h - main.h + 540) % 360) - 180);
			// Pale tints and greys have too little color to spoil a blend.
			return hex !== darkest && l > (main.l >= LIGHT ? 0.7 : 0.3) && (c < 0.06 || apart <= 100);
		})
		.slice(0, 6);
}

/** Shades of a light or a gray brand color, from close to white down to one that shows on a white page. */
function meshShades(brand: string): string[] {
	const { l, c, h } = hexToOklch(brand);
	if (c < GRAY) {
		const shades = l >= 0.5 ? [0.98, 0.84, 0.93, 0.78] : [0.82, 0.4, 0.66, 0.28];
		return shades.map((lightness) => oklchToHex({ l: lightness, c, h }));
	}
	const vividness = Math.min(1, c / maxChroma(l, h));
	return [
		{ l: 0.96, h },
		{ l: 0.82, h: h - 15 },
		{ l: 0.92, h: h + 8 },
		{ l: 0.87, h: h - 8 },
	].map((shade) => {
		const hue = normalizeHue(shade.h);
		return oklchToHex({ l: shade.l, c: Math.min(0.17, maxChroma(shade.l, hue) * vividness * 0.9), h: hue });
	});
}

/** The default visual: a mesh from the palette, or from relatives of the brand color. Same seed, same mesh. */
export function starterBackground(brand: string, palette: readonly string[], seed: number): string {
	const { l, c } = hexToOklch(brand);
	const related = meshColors(brand, palette);
	// Next to a light or a gray brand one more color is not enough: the picture comes out flat.
	const shades = (l >= LIGHT || c < GRAY) && related.filter((color) => color !== brand).length < 2;
	const colors = shades ? meshShades(brand) : related.length > 1 ? related : createPalette(brand, "analogous", 5).slice(1);
	// Black or white under gray shades would show as a hole.
	const base = shades && c < GRAY ? colors[1] : brand;
	const style = meshStyle({ points: scatterMeshPoints(colors, createRandom(seed)), base, spread: 60 });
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
	// Rows of two for two and four cards, so none is left alone in the last row.
	const columns = (count: number) => (count === 2 || count === 4 ? ' class="pairs"' : "");
	const sections = [
		...(steps.length
			? [
					`      <section class="wrap" id="steps">
        <h2>How it works</h2>
        <ol${columns(steps.length)}>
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
        <div>
${faq
	.map(
		({ question, answer }) => `          <details>
            <summary>${escapeHtml(question)}</summary>
            <p>${escapeHtml(answer)}</p>
          </details>`,
	)
	.join("\n")}
        </div>
      </section>
`,
				]
			: []),
		...(contact
			? [
					`      <section class="wrap" id="contact">
        <div class="card">
          <div>
            <h2>${escapeHtml(contact.headline)}</h2>
            <p>${escapeHtml(contact.text)}</p>
          </div>
          <a class="button" href="${escapeHtml(contactHref(contact.link))}">${escapeHtml(contact.action)}</a>
        </div>
      </section>
`,
				]
			: []),
	].join("");
	const [target, label] = contact
		? ["contact", contact.action]
		: steps.length
			? ["steps", "See how it works"]
			: ["features", "See the features"];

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
        overflow-wrap: break-word;
      }
      .wrap { width: min(100% - 2.5rem, 72rem); margin-inline: auto; }
      :focus-visible { outline: 2px solid var(--ring); outline-offset: 3px; }
      h1, h2, h3 { text-wrap: balance; }
      h1 { font-size: clamp(2.5rem, 6vw, 4.25rem); line-height: 1.05; letter-spacing: -0.03em; }
      h2 { font-size: clamp(1.625rem, 3vw, 2.125rem); line-height: 1.2; letter-spacing: -0.02em; }
      h3 { font-size: 1.125rem; line-height: 1.4; }
      p { text-wrap: pretty; }

      header .wrap { display: flex; flex-wrap: wrap; gap: 0.5rem 2rem; align-items: center; justify-content: space-between; padding-block: 1.25rem; }
      header strong { font-size: 1.125rem; letter-spacing: -0.01em; }
      nav { display: flex; flex-wrap: wrap; gap: 0 1.5rem; }
      nav a { padding-block: 0.375rem; color: var(--foreground); font-size: 0.9375rem; text-decoration: none; }
      nav a:hover, nav a:focus-visible { text-decoration: underline; text-underline-offset: 0.3em; }

      .button {
        display: inline-block;
        padding: 0.75rem 1.5rem;
        border-radius: var(--radius);
        background: var(--primary);
        color: var(--primary-foreground);
        font-weight: 600;
        text-align: center;
        text-decoration: none;
      }
      .button:hover { text-decoration: underline; text-underline-offset: 0.3em; }

      .hero { display: grid; gap: 3rem; padding-block: clamp(2.5rem, 6vw, 4rem) clamp(2.5rem, 6vw, 4rem); }
      .hero > *, .card > * { min-width: 0; }
      .hero p { max-width: 34rem; margin-block: 1.25rem 2rem; color: var(--muted-foreground); font-size: 1.1875rem; }
      .visual {
        min-height: clamp(16rem, 45vw, 24rem);
        border-radius: calc(var(--radius) * 2);
        ${indent(options.heroBackground, 8)}
      }

      section:not(.hero) { padding-block: clamp(2rem, 5vw, 3.5rem); }
      ul, ol { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); gap: 1.25rem; margin-top: 1.75rem; padding: 0; list-style: none; }
      li p { margin-top: 0.5rem; color: var(--muted-foreground); }
      .features li, .card { border: 1px solid var(--border); border-radius: calc(var(--radius) * 1.5); background: var(--card); color: var(--card-foreground); }
      .features li { padding: 1.75rem; }

      #steps ol { gap: 2rem; counter-reset: step; }
      #steps li { display: grid; grid-template-columns: auto 1fr; column-gap: 1rem; align-items: center; counter-increment: step; }
      #steps li p { grid-column: 2; margin-top: 0.25rem; }
      #steps li::before {
        content: counter(step);
        display: grid;
        place-items: center;
        width: 2.25rem;
        height: 2.25rem;
        border-radius: 50%;
        background: var(--accent);
        color: var(--accent-foreground);
        font-weight: 600;
      }

      #faq { display: grid; gap: 1rem 3rem; }
      details { border-bottom: 1px solid var(--border); }
      summary { display: flex; gap: 1.5rem; align-items: center; justify-content: space-between; padding-block: 1.125rem; font-weight: 600; cursor: pointer; list-style: none; }
      summary::-webkit-details-marker { display: none; }
      summary::after {
        content: "";
        flex: none;
        width: 0.5rem;
        height: 0.5rem;
        margin: -0.25rem 0.25rem 0;
        border: solid var(--muted-foreground);
        border-width: 0 2px 2px 0;
        transform: rotate(45deg);
      }
      [open] > summary::after { margin-top: 0.25rem; transform: rotate(225deg); }
      details p { max-width: 42rem; padding-bottom: 1.25rem; color: var(--muted-foreground); }

      .card { display: flex; flex-wrap: wrap; gap: 1.5rem 3rem; align-items: center; justify-content: space-between; padding: clamp(1.5rem, 5vw, 3rem); }
      .card p { max-width: 36rem; margin-top: 0.5rem; color: var(--muted-foreground); }

      footer { margin-top: clamp(1rem, 4vw, 2.5rem); border-top: 1px solid var(--border); padding-block: 1.75rem; color: var(--muted-foreground); font-size: 0.875rem; }

      @media (min-width: 40rem) {
        .pairs { grid-template-columns: 1fr 1fr; }
        #steps li { display: block; }
        #steps li::before { margin-bottom: 1rem; }
      }
      @media (min-width: 56rem) {
        .hero { grid-template-columns: 1.1fr 1fr; gap: 4rem; align-items: center; }
        .visual { min-height: 30rem; }
        #faq { grid-template-columns: 1fr 2fr; }
        #faq details:first-child summary { padding-top: 0.5rem; }
      }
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
        <div>
          <h1>${escapeHtml(options.headline)}</h1>
          <p>${escapeHtml(options.tagline)}</p>
          <a class="button" href="#${target}">${escapeHtml(options.action ?? label)}</a>
        </div>
        <div class="visual" aria-hidden="true"></div>
      </section>
      <section class="features wrap" id="features">
        <h2>Features</h2>
        <ul${columns(options.features.length)}>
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
