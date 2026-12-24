import type { APIRoute } from "astro";
import {
	getCardsPath,
	getGeneratorContrastPath,
	getGeneratorGradientPath,
	getGeneratorMeshPath,
	getGeneratorPalettePath,
	getGeneratorScalePath,
	getGeneratorThemePath,
	getMcpPath,
	getPalettesPath,
} from "@/config";
import { CLAUDE_CODE_INSTALL, MCP_BUNDLE_URL, mcpTools } from "@/data/mcp";
import colors from "@/data/colors.json";
import { readyPalettes } from "@/data/palettes";

/** What an AI agent needs when a person gives it a link to the site. Format: https://llmstxt.org */
export const GET: APIRoute = ({ site }) => {
	const url = (path: string) => new URL(path, site).href;
	const text = `# color.xima

> Free, open-source color tools for people who build websites: ${colors.length} CSS gradients, ${readyPalettes.length} ready palettes, and generators for palettes, gradients, themes and Tailwind scales.

If you can run an MCP server, connect the one from this project: it returns exact colors and code, so you do not have to read these pages. Otherwise build a link from the patterns below and give it to the person. Each link opens with the colors already in place.

## MCP server

- [Setup](${url(getMcpPath())}): one file, runs locally on Node.js 20 or newer, no account
- Claude Code: \`${CLAUDE_CODE_INSTALL}\`
- [Server file](${MCP_BUNDLE_URL}): start it with \`node\`

Tools:

${mcpTools.map((tool) => `- \`${tool.name}\`: ${tool.text}`).join("\n")}

## Links you can build

Colors are six-digit hex codes without \`#\`.

- [Palette](${url(getGeneratorPalettePath())}?colors=3b2314-e8a24c-fff8ec): \`?colors=\` with 2 to 10 colors, joined by \`-\`
- [Light and dark theme, and a starter site](${url(getGeneratorThemePath())}?color=0f766e): \`?color=\` for one brand color, \`&colors=\` for a palette
- [Gradient](${url(getGeneratorGradientPath())}?colors=0f766e-5eead4-fef3c7): \`?colors=\` with 2 to 10 colors
- [Mesh gradient](${url(getGeneratorMeshPath())}?seed=0f766e,5eead4,fbbf24): \`?seed=\` with 2 to 10 colors, joined by commas
- [Tailwind scale from 50 to 950](${url(getGeneratorScalePath())}?color=0f766e): \`?color=\`
- [Contrast check](${url(getGeneratorContrastPath())}?text=3b2314&background=fff8ec): \`?text=\` and \`&background=\`
- [Ready palettes](${url(getPalettesPath())}?q=bakery): \`?q=\` with a business, a mood or a color

## shadcn/ui

- [A ready palette as a shadcn/ui theme](${url("/r/bakery-morning.json")}): run \`npx shadcn@latest add ${url("/r/bakery-morning.json")}\`. Names: ${readyPalettes.map(({ name }) => name).join(", ")}
- [A gradient as a Tailwind CSS v4 class](${url("/r/glow-siri-halo.json")}): run \`npx shadcn@latest add ${url("/r/glow-siri-halo.json")}\`, then use the class \`radial-glow-siri-halo\`. Any name from the gradient list works, and the class is always \`radial-\` and the name
- [Everything that installs, as JSON](${url("/r/registry.json")}): to install by short name, add \`"@xima": "${url("/r/")}{name}.json"\` to \`registries\` in \`components.json\`, then run \`npx shadcn@latest add @xima/glow-siri-halo\`

## Data

- [All gradients](${url(getCardsPath())})
- [Gradient list as JSON](${url("/data/catalog.json")}): name, description, colors, page address
- [Gradient code as JSON](${url("/data/snippets.json")}): the exact CSS, Tailwind and React code of each gradient
`;
	return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
