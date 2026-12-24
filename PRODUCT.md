# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Frontend developers and designers who need a ready-made CSS gradient for a real surface (hero, card, banner, section background, gradient text) and want the code in seconds.

Usage situation: the visitor arrives mid-task with an editor open, scans a grid of previews, recognises the gradient visually rather than by name, copies a snippet, and leaves. Sessions are short and scan-driven, not exploratory.

No other audience, persona, market size, or usage metric is recorded anywhere in the repository. Do not invent one.

## Product Purpose

`color.xima.work` is a static, curated gallery of CSS gradients. It also generates color palettes from the same neutral, copy-first interface. It exists so that a gradient can be found visually and pasted into a project without rewriting it: every preview is rendered by the same CSS rule that the copy button emits.

Success means: the visitor finds a gradient by scanning or searching, and copies a working snippet in CSS3 or Tailwind CSS v4 form on the first try.

## Positioning

The copy output is derived from the shipped stylesheet, not authored separately. `src/data/css-snippets.ts` reads `src/styles/gradients.css` at build time, extracts the rule body for a class name, and converts the same declarations into Tailwind v4 arbitrary utilities. Preview and snippet cannot drift apart.

Everything else follows from that: the catalogue is a real stylesheet (`src/styles/gradients.css`, ~3400 lines), the index is a flat data file (`src/data/colors.json`, 388 entries), and the whole site is prerendered static output with no gradient API or editor state to sync.

## Operating Context

- Entry points are deep and shallow alike: the landing page, a category collection, a single gradient detail page from search or a shared link, `/daily/`, `/random/`, or the generator.
- Global search is an overlay mounted in the shared layout on every page (`src/components/SearchOverlay.astro`), opened from the header button or `Cmd/Ctrl+K`; `Esc` and a backdrop click close it, up and down choose a result, and Enter opens it. It shows at most 8 matches: the site's own pages first when the words name one (`src/scripts/site-pages.ts`: "theme", "contrast", "mcp"), then palettes and gradients, each a direct link. On a page that renders the in-page search bar the overlay yields the shortcut and stays click-only, so the two search UIs never fire together.
- The primary browsing surface is `/cards/`: an in-page search field, a row of tag filter chips, a result count, and a two-column grid of gradient cards, each with a preview, a name link, a CSS3/Tailwind format switch, and a copy button.
- Copying is the terminal action. The button swaps its label to "Copied" for ~1.5s (1.4s on detail pages) and restores itself; there is no toast, modal, or account state.
- Detail pages show the gradient large, its colors (click to copy, open in the gradient or palette generator), six similar gradients by color, plus Shiki-highlighted CSS3 and Tailwind snippets with per-snippet copy buttons, the shadcn/ui install command, and a "Back" link that prefers the in-site referrer.
- The generator (`/generator/`) previews any catalogue gradient as a color block (card / hero / button preset) or as gradient text (size, weight, animation), and copies Tailwind, CSS3, background-only, or React output.

## Capabilities and Constraints

Routes (all prerendered, `output: "static"`):

- `/` — landing: centred hero (the outcome as the title, a brand color field that opens `/generator/theme/?color=` and still opens that page without JavaScript, where a note says that the theme shown is an example, light and dark sample interfaces that follow the color through the real `createTheme` (`ThemeHero`), links to `/cards/`, `/generator/palette/` and `/mcp/`), a full-bleed three-row gradient marquee with one family per row — linear, conic, mesh — the most colorful of each, picked deterministically at build time (`GradientMarquee`), captioned with links to those three collections, twelve section cards (gallery, palette generator, gradient generator, theme generator, Tailwind scale, presets generator, mesh generator, Instagram post, ready palettes, picks, Pantone, MCP), and a collections panel linking `/daily/`, `/random/`, and every tag collection.
- `/cards/` — full gallery of all gradient cards under the heading "388 CSS gradients" (counted at build), with in-page search, tag filters (one swipeable row on phones), and a color picker that puts the closest gradients first. The search is in the URL: `?q=grainy+blue&tag=noise&color=7c3aed`; such a link keeps the grid invisible until the search has run, so the page does not jump.
- `/gradient/[slug]/` — detail page per gradient, with its colors, whether black or white text reads on it (measured on `src/data/thumbs.json`), code, and similar gradients.
- `/collection/[tag]/` — one page per tag from `tagOrder`.
- `404` — unknown addresses, noindex, links to the gallery, the palette generator, and a random gradient.
- `/generator/` — hub linking every generator.
- `/generator/palette/` — color palette generator: spacebar or button for a new palette, per-color lock, drag or arrow keys to reorder, sliders that shift the whole palette (lightness, vividness, warmth, hue; locked colors stay), native color picker, six harmonies, start from a brand color, a pasted palette (a list, CSS, or a link from another tool) or an image (picked, dropped or pasted; read in the browser, never uploaded), undo/redo, 50-950 scales, WCAG contrast table, color blindness preview with the pairs that merge, CSS / Tailwind v4 / SCSS / JSON / Figma export, PNG and SVG images, and a shareable `?colors=` URL with the main color in `&color=` (the color the palette was started from, else the most vivid locked one). Hands its colors to the mesh generator through `?seed=`, and the colors with the main one to the theme generator.
- `/palettes/` — curated five-color palettes (`src/data/palettes.ts`), text color to background: search by business, mood or color, mood filter, `?q=` and `?mood=` in the URL, copy hex, save, and links to the palette and theme generators.
- `/palettes/[name]/` — one ready palette: colors to copy, a light and a dark sample in its theme, Tailwind, CSS and shadcn/ui code, and three similar palettes.
- `/generator/gradient/` — linear, radial, or conic gradient from 2-10 stops (picked, or typed as hex, rgb(), or a name): angle, center, sRGB / OKLab / OKLCH blending, random colors, undo and redo, CSS / Tailwind / React code, PNG, save to Favorites, state in the URL. `?colors=` accepts a palette.
- `/generator/theme/` — light and dark shadcn/ui theme from one brand color (`?color=7c3aed`, `&neutral=gray`, `&radius=0.5`) or a whole palette (`?colors=`: lightest for the page, or only its hue when it is too strong for a whole page, darkest for text, the rest for accents): two live interface samples with the `shadcn add` command and its file right under them, every token with copy, output for shadcn/ui to paste, plain CSS, or JSON, two files for Figma variables, and a one-page starter site to preview and download.
- `/generator/scale/` — 50-950 Tailwind scale from one color (`?color=`, `&name=`): the color stays exact on its step, light and dark sample, which steps are readable as text, Tailwind v4 / CSS / SCSS / JSON / Figma.
- `/generator/contrast/` — WCAG contrast of a text and background pair (`?text=`, `&background=`): sample text, pass or fail per use, the closest text or background color that passes.
- `/generator/presets/` — block and text generator for catalog gradients.
- `/generator/mesh/` — custom mesh gradient from color points, with random colors, undo and redo, and its state in the URL.
- `/generator/instagram/` — gradient framed at Instagram size, exported as PNG.
- `/mcp/` — one real exchange with the server (`bun run mcp:example` asks it and saves the answer, a test keeps it current), then how to connect the MCP server: one-click extension for Claude Desktop (`mcp/bundle/color-xima.mcpb`), one-command plugin for Claude Code (`.claude-plugin/marketplace.json` points at `mcp/bundle/`), download and per-app setup for the rest, example prompts, tool list (`src/data/mcp.ts`, kept in step with the server by a test).
- `/daily/` — deterministic gradient of the day (redirect page).
- `/random/` — random gradient (redirect page, `noindex`).
- `/r/<name>.json` — every ready palette as a shadcn/ui theme and every gradient as a Tailwind v4 `@utility` class named like its class in `gradients.css`, for `npx shadcn@latest add <address>`. Built in `src/lib/registry.ts` from the CSS snippets; gradients and palettes share one set of names, and a clash fails the build.
- `/r/registry.json` — index of all of them in the shadcn registry format, so a project can configure the namespace `@xima` as `https://color.xima.work/r/{name}.json`.
- `/robots.txt` — robots policy with sitemap link.
- `/llms.txt` — for AI agents that were given a link to the site: how to connect the MCP server, URL patterns that open each generator with colors in place, and the JSON data files.

Color engine:

- `src/lib/color` is pure TypeScript with no dependencies and no DOM or Node APIs. Every palette, scale, contrast value, and token export on the site comes from it. New color math goes there, with unit tests in `tests/unit/color.test.ts`.

MCP server:

- `mcp/` is a local stdio server (`bun run mcp`) that gives AI agents the same catalog and color engine the site uses. Tools must return code derived from `gradients.css` or `src/lib/color`, never authored separately. Tools that return palettes also return a small PNG of them (`mcp/picture.ts`), and `search_gradients` does the same from `src/data/thumbs.json`, which `bun run mcp:build` retakes when `gradients.css` changes. Tests in `tests/mcp` drive it as a child process.
- The same file is a command line for people (`mcp/cli.ts`): palettes, gradients, themes, scales and contrast, with the same answers as the tools through `mcp/answers.ts`. Started with no arguments by an app, it is the MCP server; in a terminal it shows help. `mcp/bundle/` is also the npm package `color-xima`, ready to publish.

Data and taxonomy:

- 388 gradient entries in `src/data/colors.json`, loaded through an Astro content collection (`src/content.config.ts`) with a `{ name, index, className }` schema; card order follows `index`.
- 14 tags in fixed order (`src/data/tags.ts`): glow, mesh, linear, radial, conic, repeating, multi-stop, transparent, border, noise, femme, masc, flag, other. Tags are derived from the gradient name prefix, one tag per gradient; anything unmatched becomes `other`.
- Descriptions are generated from the gradient name (`src/data/descriptions.ts`), not hand-written per gradient.

Search:

- Search ranks by words and by real colors (`src/data/search.ts`, shared with the MCP server): "purple", "dark green", "ocean". Fuse.js catches typos and ids when no gradient ranks. The palette search and the pages in the overlay read a query again with one-letter slips and swaps corrected (`src/data/typos.ts`), only when it finds nothing as typed. The index is `/data/catalog.json`, a prerendered file fetched when a search starts. Copy buttons on cards read `/data/snippets.json` the same way, so pages do not carry the catalog twice.
- Two search implementations exist, with different jobs. The overlay is mounted globally and navigates: a match links straight to a detail page or to a tool of the site. The in-page search + tag filter bar (`ColorsControls`) is rendered on `/cards/` (`showControls={true}`) and filters in place: it hides non-matching `[data-color-item]` cards, updates a "Showing N of 388 gradients" count, and reveals a "No gradients found" empty state with a "Clear filters" button when nothing matches. Search term and tag chip combine (AND). A picked color, or a hex typed into the field, reorders the cards by distance and hides nothing.

Constraints:

- Static Astro 7 build, Vercel deployment, Bun as package manager. No server runtime, database, auth, or analytics in the repository.
- Client JavaScript is deliberately small: inline scripts for header behaviour and redirects; bundled scripts for search, copy, favorites, and the generators.
- SEO is first-class: canonical URLs, sitemap, robots, per-page titles/descriptions, OG and Twitter metadata with a 1200x630 picture: every gradient and ready palette has its own (`public/og/`), the theme generator has `/og-theme.jpg`, other pages share `/og-default.jpg` (overridable per page via the layout's `ogImage` and `ogImageAlt` props). Route behaviour, slugs, class names, and canonicals are load-bearing.
- All visible UI copy is English.
- The site is dark only: `class="dark"` is fixed on `<html>` in `BaseLayout.astro`. The toggle was removed on purpose in August 2026; components keep their light values.
- Site URL is `https://color.xima.work`, overridable via `PUBLIC_SITE_URL`.
- `public/og-default.jpg` and `public/og-theme.jpg` are generated, not hand-made: `bun run og` (`scripts/generate-og.mjs`) renders them from the real `createTheme`, `src/styles/gradients.css` and ready palettes with Playwright. Regenerate them rather than editing the images.
- `public/og/` is generated too: `bun run og:pages` (`scripts/og-pages.ts`) makes the pictures that are missing or changed. They are committed because the build machines have no Chrome, and kept near 10 KB each because every plugin install clones the repository. A unit test fails when one is missing or stale.

## Brand Commitments

- Name and wordmark: `color.xima` / `color.xima.work`; default title "One brand color to a light and dark theme - color.xima" (`src/config/seo.ts`).
- Custom SVG logotype (`src/components/logotype.astro`), filled `#222222` in light and white in dark; favicon set in `public/favicons/`, mask-icon colour `#222222`.
- Author credit in the footer: proxima812, linked to GitHub; the header carries a GitHub stars badge for `proxima812/color.xima.work`.
- Voice in existing copy is short, lowercase-leaning, and factual ("Free, open source, no account.", "Type to search...", "No gradients found").

## Evidence on Hand

- Real content: `src/styles/gradients.css` (the gradients themselves), `src/data/colors.json` (388 catalogue entries), `src/data/tags.ts`, generated descriptions.
- Public artefacts: live site `https://color.xima.work`, GitHub repository `proxima812/color.xima.work`, MIT `LICENSE`.
- Absent, and not to be fabricated: testimonials, user counts, traffic or performance metrics, pricing, roadmap, and any claim about who uses the site.

## Product Principles

1. **The gradients are the product.** Everything else on screen is packaging. When a change makes the interface more expressive at the cost of gradient legibility, it is a regression.
2. **Preview equals snippet.** Any feature that shows a gradient must show the same CSS the copy button emits; snippets stay derived from `gradients.css`.
3. **Scan, then copy.** Optimise for recognising a gradient by eye and copying it in one action. Extra steps between seeing and copying are the expensive kind of complexity here.
4. **Static and cheap.** Prefer build-time work and small inline scripts over client runtime. New dependencies need a reason the current stack cannot cover.
5. **One shell, one language.** The interface is dark so the gradients carry the color; UI copy is English only.

## Accessibility & Inclusion

Implemented today, and checked by axe on every page in CI: semantic landmarks and headings, `role="list"`/`role="listitem"` on the gallery, `aria-pressed` on format and filter toggles, `aria-current` on category navigation, `aria-label` on icon-only controls, `role="dialog"` + `aria-modal` + `Esc` on the search overlay, `aria-keyshortcuts` on the search trigger, decorative gradients marked `aria-hidden`, and `prefers-reduced-motion: reduce` handling for generator text animations (including in the emitted snippet).

No formal conformance target (WCAG level, audit, or statement) is declared anywhere in the repository: undetermined. Do not claim one.
