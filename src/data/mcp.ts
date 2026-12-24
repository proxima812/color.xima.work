/** What the `/mcp/` page and README say about the server in `mcp/`. A test keeps the tool list in step with it. */
export const MCP_BUNDLE_URL =
	"https://raw.githubusercontent.com/proxima812/color.xima.work/main/mcp/bundle/color-xima-mcp.mjs";

export const MCP_EXTENSION_URL =
	"https://raw.githubusercontent.com/proxima812/color.xima.work/main/mcp/bundle/color-xima.mcpb";

/** Adds the marketplace in `.claude-plugin/` and installs the plugin in `mcp/bundle/` from it. */
export const CLAUDE_CODE_INSTALL =
	"claude plugin install color-xima --marketplace proxima812/color.xima.work";
/** The plugin has no version number, so every commit to main counts as an update. */
export const CLAUDE_CODE_UPDATE = "claude plugin update color-xima@color-xima";

export const mcpTools = [
	{ name: "search_gradients", text: "Finds catalog gradients by words, by color, or by light and dark." },
	{ name: "get_gradient", text: "Gives the code as CSS, Tailwind, React, SCSS, SwiftUI, or Flutter." },
	{ name: "list_collections", text: "Lists gradient families and the hand-made picks." },
	{ name: "search_palettes", text: "Finds ready palettes for a business, a mood, or a color." },
	{ name: "generate_palette", text: "Makes one palette or several to choose from, from your brand color or at random, with links to edit them here." },
	{ name: "adjust_palette", text: "Makes a palette lighter, calmer, warmer, or shifts its hue, and keeps the colors you name." },
	{ name: "create_scale", text: "Turns one color into a 50-950 scale." },
	{ name: "check_contrast", text: "Checks text against its background and suggests a color that passes." },
	{ name: "convert_color", text: "Converts between hex, rgb, hsl, and oklch." },
	{ name: "create_gradient", text: "Builds a linear, radial, conic, or mesh gradient from any colors." },
	{ name: "create_theme", text: "Makes a light and dark theme with shadcn/ui variable names." },
	{ name: "create_starter_site", text: "Writes a complete landing page from your palette, as one HTML file." },
] as const;

export const mcpPrompts = [
	"Use color-xima. I am building a site for my bakery and have no colors yet. Show me three palettes with links and let me choose.",
	"Use color-xima to make a light and dark theme from #0f766e for my shadcn/ui project, and put it in my CSS.",
	"I like the second palette, but make it a little warmer and calmer, and keep the green as it is.",
	"Find a dark gradient with purple and blue for my hero section and add it as a Tailwind class.",
	"Check every text color in this file against its background, and fix the ones that are hard to read.",
] as const;

/** What to tell an agent about a palette. Useful without the MCP server too, so the colors are spelled out. */
export function agentPrompt(colors: readonly string[], brand?: string): string {
	return `Use this palette for my site: ${colors.join(", ")}.${brand ? ` ${brand} is my brand color, so keep it exact and use it for the main buttons.` : ""}

Make a light and a dark theme from it: the lightest color is the page, the darkest is the text, the rest are accents. If you have the color-xima tools, call create_theme with the palette${brand ? ` and brand: ${brand}` : ""}. Put the theme into my CSS as variables and use them instead of fixed colors. Then check that every text is readable on its background (WCAG AA), and show me the result.`;
}
