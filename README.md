# color.xima

**One brand color in. A light and dark site theme out.** Free, open source, no account.

<!-- needs deploy -->
[Try it in the browser](https://color.xima.work) · [Terminal and Claude Code](#try-it) · [AI agents](#ai-agents) · [shadcn/ui](#shadcnui)

![Typing a brand color on color.xima.work: the light and the dark sample site change with it, then the theme page gives a theme.json file and the shadcn command that installs it](docs/images/demo.webp)

[![CI](https://github.com/proxima812/color.xima.work/actions/workflows/ci.yml/badge.svg)](https://github.com/proxima812/color.xima.work/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

## Try it

<!-- needs deploy -->
**In the browser:** open [color.xima.work](https://color.xima.work) and type your color.

<!-- needs npm publish -->
**In the terminal** (Node.js 20 or newer):

```bash
npx color-xima theme "#0f766e" > theme.css
```

**In Claude Code:**

```bash
claude plugin install color-xima --marketplace proxima812/color.xima.work
```

Other apps: [AI agents](#ai-agents). Already on shadcn/ui: [install by URL](#shadcnui).

## What you get

**A theme for your site**

- **Theme generator.** One color or a whole palette becomes a light and a dark theme for shadcn/ui, plain CSS or JSON, where each text color passes WCAG AA on the background it is made for. You can also download a one-page starter site in the same colors.
- **Tailwind scale.** One color becomes every shade from 50 to 950. Your color stays exact on its own step.
- **Contrast checker.** See whether text reads on its background, and take the closest color that does.

**Colors when you have none yet**

- **64 ready palettes.** Search "bakery", "wedding" or "ocean", see each one on a light and a dark page, copy the code.
- **Palette generator.** Press space, lock what you like, or start from a brand color or a photo. The photo never leaves your browser.

**Gradients**

- **388 curated CSS gradients.** Search by word or by color, copy as CSS or Tailwind CSS v4.
- **Gradient and mesh generators.** Build your own, share it as a link, download a PNG.

Palettes, scales and themes also download as design tokens for Figma variables.

![The palette generator: five colors with their code and their 50-950 scales](docs/images/palette.png)

## shadcn/ui

Every ready palette (as a theme) and every gradient (as a Tailwind CSS v4 class) installs by URL:

<!-- needs deploy -->
```bash
npx shadcn@latest add https://color.xima.work/r/bakery-morning.json
npx shadcn@latest add https://color.xima.work/r/mesh-amethyst-cloud.json
```

A palette replaces the theme colors in your CSS. A gradient adds one class, and the command prints its name, here `radial-mesh-amethyst-cloud`.

To use short names, add the registry to `components.json`:

<!-- needs deploy -->
```json
{
  "registries": {
    "@xima": "https://color.xima.work/r/{name}.json"
  }
}
```

<!-- needs deploy -->
```bash
npx shadcn@latest add @xima/bakery-morning
npx shadcn@latest search @xima -q bakery
```

<!-- needs deploy -->
**A theme from your own color** has no URL, so it takes a file first. Download `theme.json` from the [theme generator](https://color.xima.work/generator/theme/) or make it in the terminal, then add it:

<!-- needs npm publish -->
```bash
npx color-xima theme "#0f766e" --format shadcn > theme.json
npx shadcn@latest add ./theme.json
```

The project needs `npx shadcn@latest init` first. Your brand color stays exact as `primary`, so it can be too weak for text: the link button of shadcn/ui writes in `text-primary`, and the theme has `text-link` for that.

## Command line

<!-- needs npm publish -->
```bash
npx color-xima palette "#a4501f"         # a palette around your color
npx color-xima palettes bakery           # ready palettes by business, mood or color
npx color-xima gradients purple aurora   # gradients by mood, material or color
npx color-xima gradient aurora-lav       # the code of one gradient
npx color-xima scale "#7c3aed"           # a 50-950 scale
npx color-xima contrast "#777" white     # is this text readable?
```

Only code goes to standard output, so `>` saves a clean file. All commands and options: [mcp/package-readme.md](mcp/package-readme.md).

The same program is one file that runs without npm. [Download it](#any-other-app) and write `node ~/.color-xima/mcp.mjs` instead of `npx color-xima`.

## AI agents

An MCP server gives Claude, Codex, Cursor, VS Code and other apps the same palettes, gradients and color math. It runs on your computer. Ask in plain words:

> I am building a site for my bakery and have no colors yet. Show me three palettes with links and let me choose.

Palettes and gradients come back with a numbered picture, so "take the second one" is enough.

### Claude Desktop

Download [color-xima.mcpb](https://raw.githubusercontent.com/proxima812/color.xima.work/main/mcp/bundle/color-xima.mcpb), open it, and press Install.

### Claude Code

Needs Node.js 20 or newer.

```bash
claude plugin install color-xima --marketplace proxima812/color.xima.work
```

To update later, run `claude plugin update color-xima@color-xima` and restart Claude Code.

### Any other app

Needs Node.js 20 or newer. Download the server, it is one file:

```bash
mkdir -p ~/.color-xima && curl -fsSL https://raw.githubusercontent.com/proxima812/color.xima.work/main/mcp/bundle/color-xima-mcp.mjs -o ~/.color-xima/mcp.mjs
```

Connect it:

```bash
# Codex
codex mcp add color-xima -- node ~/.color-xima/mcp.mjs

# Cursor, VS Code and others: prints a settings block to paste
node ~/.color-xima/mcp.mjs --config
```

Or skip the download and let npm fetch it:

<!-- needs npm publish -->
```bash
codex mcp add color-xima -- npx -y color-xima mcp
```

### What it can do

| Tool | What it does |
| --- | --- |
| `search_gradients` | Finds catalog gradients by words, by color, or by light and dark |
| `get_gradient` | Gives the code as CSS, Tailwind, React, SCSS, SwiftUI or Flutter |
| `list_collections` | Lists gradient families and curated picks |
| `search_palettes` | Finds ready palettes for a business, a mood, or a color |
| `generate_palette` | Makes one palette or several to choose from, from your brand color or at random, with links to edit them |
| `adjust_palette` | Makes a palette lighter, calmer or warmer, or shifts its hue, and keeps the colors you name |
| `create_scale` | Turns one color into a 50-950 scale |
| `check_contrast` | Checks text against its background and suggests a color that passes |
| `convert_color` | Converts between hex, rgb, hsl and oklch |
| `create_gradient` | Builds a linear, radial, conic or mesh gradient from any colors |
| `create_theme` | Makes a light and dark theme with shadcn/ui variable names |
| `create_starter_site` | Writes a complete landing page from your palette, as one HTML file |

The `build_site` prompt goes from "no colors yet" to a working page step by step. Three starter sites the server wrote from three ready palettes, before any editing:

![A bakery site in warm browns, a dark hosting site in green, and a finance site in blue](docs/images/sites.png)

## Local development

Needs [Bun](https://bun.sh).

```bash
bun install
bun run dev
```

Open `http://localhost:4321`. To make the MCP server link to your local copy, set `COLOR_XIMA_URL=http://localhost:4321` in its environment.

| Command | What it does |
| --- | --- |
| `bun run check` | Types and Astro diagnostics |
| `bun run lint:ui` | Looks for common interface mistakes in `src/`, offline |
| `bun run test` | Unit tests and MCP server tests |
| `bun run build` | Builds the site into `dist/` |
| `bun run test:e2e` | Drives `dist/` in your installed Chrome |
| `bun run mcp:build` | Rebuilds the one-file MCP server; run it after changing colors, gradients or tools |
| `bun run og` | Redraws the social preview image |
| `bun run readme:images` | Takes the README pictures again from the built site |
| `bun run readme:demo` | Records the animation at the top again; needs `img2webp` (`brew install webp`) |

CI runs all the checks on every pull request.

## How it is built

A static [Astro](https://astro.build) site with Tailwind CSS v4 and very little client JavaScript.

```text
src/styles/gradients.css   the gradients; every snippet is read from here
src/data/                  catalog, tags, picks, snippet formats
src/lib/color/             color engine: OKLCH, palettes, scales, contrast, themes
src/components/, src/pages/  the site
mcp/                       MCP server on top of the same catalog and engine
tests/                     unit, mcp and e2e
```

Previews and copied code never drift apart: both come from the same stylesheet rule or the same engine function.

## Contributing

Issues and pull requests are welcome. A new gradient takes one CSS rule and one JSON entry: [CONTRIBUTING.md](CONTRIBUTING.md) shows both.

## License

Code: [MIT](LICENSE). The gradients themselves are public domain (CC0): use them anywhere, including commercial work, with no attribution.
