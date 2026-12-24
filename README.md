# color.xima.work

**Color palettes and gradients you can copy, or ask your AI agent for.**

[Live site](https://color.xima.work) · [Connect an AI agent](#use-it-from-your-ai-agent) · [Issues](https://github.com/proxima812/color.xima.work/issues)

![The palette generator with five colors, their code and their 50-950 scales](docs/images/palette.png)

- **Palette generator.** Press space, lock the colors you like, or start from your brand color or a photo (it never leaves your browser). Every color comes with a 50-950 scale, a contrast check, and a color blindness check.
- **388 hand-made CSS gradients.** Search, filter, copy as CSS or Tailwind CSS v4.
- **Theme generator.** One brand color becomes a light and a dark shadcn/ui theme with readable text everywhere. Install it with one `shadcn add` command, or download a starter site in the same colors.
- **Tailwind scale generator.** One color becomes every shade from 50 to 950, and stays exact on its own step.
- **Contrast checker.** See whether text reads on its background, and take the closest color that does.
- **Gradient generator.** Linear, radial, or conic, up to 10 colors, with smooth OKLCH blending and a link you can share.
<<<<<<< HEAD
- **64 ready palettes.** Type "bakery", "wedding" or "ocean", open one and make it yours.
=======
- **56 ready palettes.** Type "bakery", "wedding" or "ocean", see one on a light and a dark page, and copy it as code or as a prompt for your AI agent.
>>>>>>> 57b827b (Write the night report)
- **Search by color.** Pick a color in the gallery and the closest of 388 gradients come first.
- **Mesh, preset and Instagram generators.** Build your own, download a PNG.
- **Take it to Figma.** Palettes, scales and themes download as design tokens that Figma imports as variables.
- **MCP server.** Claude, Codex, Cursor and VS Code can pick colors, make a light and dark theme, and write a starter site.

Free, open source, no account, no tracking.

## Use it from your AI agent

**Claude Desktop:** download [color-xima.mcpb](https://raw.githubusercontent.com/proxima812/color.xima.work/main/mcp/bundle/color-xima.mcpb), open it, and press Install.

**Claude Code** (needs Node.js 20 or newer):

```bash
claude plugin install color-xima --marketplace proxima812/color.xima.work
```

To get new palettes and tools later, run `claude plugin update color-xima@color-xima` and restart Claude Code.

**Everything else** needs Node.js 20 or newer. Download the server, it is one file:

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

Then ask in plain words:

> I am building a site for my bakery and have no colors yet. Show me three palettes with links and let me choose.

Palettes and gradients come back with a numbered picture, so "take the second one" is enough.

Three sites it wrote from three ready palettes, before any editing:

![A bakery site in warm browns, a dark hosting site in green, and a finance site in blue](docs/images/sites.png)

| Tool | What it does |
| --- | --- |
| `search_gradients` | Finds catalog gradients by words, by color, or by light and dark |
| `get_gradient` | Gives the code as CSS, Tailwind, React, SCSS, SwiftUI or Flutter |
| `list_collections` | Lists gradient families and hand-made picks |
| `search_palettes` | Finds ready palettes for a business, a mood, or a color |
| `generate_palette` | Makes one palette or several to choose from, from your brand color or at random, with links to edit them |
| `adjust_palette` | Makes a palette lighter, calmer or warmer, or shifts its hue, and keeps the colors you name |
| `create_scale` | Turns one color into a 50-950 scale |
| `check_contrast` | Checks text against its background and suggests a color that passes |
| `convert_color` | Converts between hex, rgb, hsl and oklch |
| `create_gradient` | Builds a linear, radial, conic or mesh gradient from any colors |
| `create_theme` | Makes a light and dark theme with shadcn/ui variable names |
| `create_starter_site` | Writes a complete landing page from your palette, as one HTML file |

The server also has a `build_site` prompt that goes from "no colors yet" to a working page step by step.

## Run it locally

Needs [Bun](https://bun.sh).

```bash
bun install
bun run dev
```

Open `http://localhost:4321`. To make the MCP server link to your local copy, set `COLOR_XIMA_URL=http://localhost:4321` in its environment.

| Command | What it does |
| --- | --- |
| `bun run check` | Types and Astro diagnostics |
| `bun run test` | Unit tests and MCP server tests |
| `bun run build` | Builds the site into `dist/` |
| `bun run test:e2e` | Drives `dist/` in your installed Chrome |
| `bun run mcp:build` | Rebuilds the one-file MCP server; run it after changing colors, gradients or tools |
| `bun run og` | Redraws the social preview image |
| `bun run readme:images` | Takes the README pictures again from the built site |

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
