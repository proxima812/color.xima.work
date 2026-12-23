import { McpServer } from "@modelcontextprotocol/server";
import { picks } from "@/data/picks";
import { tagOrder } from "@/data/tags";
import * as z from "zod/v4";
import packageJson from "../package.json" with { type: "json" };
import { catalog, getGradient, listCollections, searchCatalog, SITE_URL, type CatalogGradient } from "./catalog";

const GRADIENT_FORMATS = ["css", "tailwind", "react", "scss", "swiftui", "flutter"] as const;
type GradientFormat = (typeof GRADIENT_FORMATS)[number];

const INSTRUCTIONS = `color.xima gives you ${catalog.length} hand-made CSS gradients.
Find one with search_gradients (by words, by colors, or both), then get its code with get_gradient.
Paste the returned code as is; it is the exact CSS shown on ${SITE_URL}.`;

function text(...parts: string[]) {
	return { content: [{ type: "text" as const, text: parts.join("\n\n") }] };
}

function codeBlock(language: string, code: string): string {
	return `\`\`\`${language}\n${code}\n\`\`\``;
}

function summarize(item: CatalogGradient): string {
	const lines = [
		`${item.name} (${item.tag})`,
		`  colors: ${item.colors.join(" ")}`,
		...(item.picks.length ? [`  good for: ${item.picks.join(", ")}`] : []),
		`  preview: ${item.url}`,
	];
	return lines.join("\n");
}

const LANGUAGES: Record<GradientFormat, string> = {
	css: "css",
	tailwind: "html",
	react: "js",
	scss: "scss",
	swiftui: "swift",
	flutter: "dart",
};

function gradientCode(item: CatalogGradient, format: GradientFormat): string {
	if (format === "swiftui" || format === "flutter") {
		const native = item.snippets[format];
		if (!native.available) throw new Error(`${item.name}: ${native.reason} Use css instead, or pick a linear gradient.`);
		return native.code;
	}
	return item.snippets[format];
}

const readOnly = { readOnlyHint: true, openWorldHint: false };

/** Everything the server offers. A fresh instance per connection, no shared state. */
export function createServer(): McpServer {
	const server = new McpServer(
		{ name: "color-xima", title: "color.xima", version: packageJson.version, websiteUrl: SITE_URL },
		{ instructions: INSTRUCTIONS },
	);

	server.registerTool(
		"search_gradients",
		{
			title: "Search gradients",
			description:
				"Find ready-made CSS gradients by words, by colors, or both. Returns names, colors and preview links; call get_gradient for the code.",
			inputSchema: z.object({
				query: z
					.string()
					.optional()
					.describe('Mood, material, color or use case, for example "purple aurora", "dark hero", "buttons"'),
				colors: z
					.array(z.string())
					.max(5)
					.optional()
					.describe('Colors the gradient should contain, for example ["#7c3aed", "cyan"]'),
				tag: z.enum(tagOrder).optional().describe("Limit to one family; see list_collections"),
				tone: z.enum(["light", "dark"]).optional().describe("Only light or only dark gradients"),
				limit: z.number().int().min(1).max(30).default(8),
			}),
			annotations: readOnly,
		},
		(input) => {
			const found = searchCatalog(input);
			if (found.length === 0) {
				return text("Nothing matches. Drop the tag or tone, try a color instead of words, or call list_collections.");
			}
			return text(...found.map(summarize));
		},
	);

	server.registerTool(
		"get_gradient",
		{
			title: "Get gradient code",
			description:
				"Get copy-ready code for one gradient in CSS, Tailwind CSS v4, React style object, SCSS, SwiftUI or Flutter.",
			inputSchema: z.object({
				name: z.string().describe('Gradient name from search_gradients, for example "glow-siri-halo"'),
				format: z.enum(GRADIENT_FORMATS).default("css"),
			}),
			annotations: readOnly,
		},
		({ name, format }) => {
			const item = getGradient(name);
			return text(summarize(item), codeBlock(LANGUAGES[format], gradientCode(item, format)));
		},
	);

	server.registerTool(
		"list_collections",
		{
			title: "List gradient collections",
			description: "List the gradient families (tags) and the hand-made picks grouped by use case.",
			annotations: readOnly,
		},
		() =>
			text(
				`Families, use as tag in search_gradients:\n${listCollections()
					.map(({ tag, count, example }) => `- ${tag}: ${count}, for example ${example}`)
					.join("\n")}`,
				`Picks by use case:\n${picks
					.map(
						(pick) =>
							`- ${pick.title}: ${pick.description}\n  ${pick.classNames.map((name) => getGradient(name).name).join(", ")}`,
					)
					.join("\n")}`,
			),
	);

	return server;
}
