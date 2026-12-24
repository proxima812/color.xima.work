# color-xima

Color palettes, CSS gradients and themes in your terminal, and an MCP server that gives the same to your AI app. It runs on your computer and needs no account. The colors come from [color.xima.work](https://color.xima.work).

```bash
npx color-xima palette "#a4501f"
npx color-xima palettes bakery
npx color-xima gradients purple aurora
```

Needs Node.js 20 or later.

## Commands

| Command | What it does |
| --- | --- |
| `palette [color]` | Makes a palette around a color, or a random one |
| `palettes <words>` | Finds a ready palette by business, mood or color |
| `gradients <words>` | Finds a CSS gradient by mood, material, color or use |
| `gradient <name>` | Prints the code: CSS, Tailwind, React, SCSS, SwiftUI or Flutter |
| `theme <color...>` | Makes a light and dark theme: CSS, Tailwind or shadcn/ui |
| `scale <color>` | Makes a 50-950 scale around a color |
| `contrast <text> <background>` | Checks whether text is readable (WCAG) |
| `mcp` | Starts the MCP server |

Every command has its own help: `npx color-xima theme --help`.

Put `#colors` in quotes, or leave the `#` out. Without quotes most shells read them as a comment.

## Save the code

Only the code goes to standard output. Previews and links go to standard error, so this file holds nothing but CSS:

```bash
npx color-xima theme "#0f766e" > theme.css
```

For a shadcn/ui project:

```bash
npx color-xima theme "#0f766e" --format shadcn > theme.json
npx shadcn@latest add ./theme.json
```

The project needs `npx shadcn@latest init` first. Each text color passes WCAG AA on the background it is made for. Your brand color stays exact as `primary`, so for text, such as the link button of shadcn/ui, use `text-link` instead of `text-primary`.

## In scripts

`--json` prints data. The exit code is 0 when all is fine, 1 when nothing was found or the contrast is too low, and 2 when the command has a mistake.

```bash
npx color-xima contrast "#777" white --target 4.5 --json
```

Colors appear only in a terminal. `NO_COLOR=1` turns them off, `FORCE_COLOR=3` turns them on.

## MCP server

Claude Code:

```bash
claude mcp add -s user color-xima -- npx -y color-xima mcp
```

Codex:

```bash
codex mcp add color-xima -- npx -y color-xima mcp
```

On Windows, put `cmd /c` before `npx`: `claude mcp add -s user color-xima -- cmd /c npx -y color-xima mcp`.

Any other app: paste the output of `npx color-xima --config` into its MCP settings.

Setup guide and examples: [color.xima.work/mcp](https://color.xima.work/mcp/)

## License

MIT. Licenses of the bundled packages are in `THIRD_PARTY_LICENSES.txt`.
