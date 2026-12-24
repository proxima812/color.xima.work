/**
 * Takes the README pictures from the real site and the real MCP server, so they can be refreshed after a redesign.
 * Usage: `bun run build && bun run readme:images`. Needs Chrome.
 */
import path from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { readyPalettes } from "../src/data/palettes";
import { startSite } from "../tests/e2e/helpers";

const root = path.resolve(import.meta.dir, "..");
const output = (name: string) => path.join(root, "docs/images", name);

const starters = [
	{
		palette: "bakery-morning",
		name: "Crumb & Co",
		headline: "Bread worth waking up for",
		tagline: "Sourdough, rye and buns, baked before sunrise in a small corner bakery.",
		action: "See today's bread",
	},
	{
		palette: "terminal",
		name: "Portside",
		headline: "Deploys you can sleep through",
		tagline: "Push your code. Portside builds it, checks it and rolls back if something breaks.",
		action: "Read the docs",
	},
	{
		palette: "blueprint",
		name: "Ledgerly",
		headline: "Know what you can spend",
		tagline: "One clear number for freelancers, after taxes, rent and the boring bits.",
		action: "Try the calculator",
	},
];
const features = [
	{ title: "Simple", text: "Nothing to learn first." },
	{ title: "Quick", text: "Done in a few minutes." },
	{ title: "Yours", text: "Change anything later." },
];

const site = await startSite();
const client = new Client({ name: "readme", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: "bun", args: [path.join(root, "mcp/index.ts")] }));

const { page } = await site.open("/generator/palette/?colors=132154-78238e-7c3aed-f48ecd-e2edf6", {
	viewport: { width: 1120, height: 936 },
	deviceScaleFactor: 2,
});
await page.addStyleTag({ content: "body > header, header { display: none !important }" });
const generator = page.locator("[data-palette-generator]");
const top = (await generator.boundingBox())!.y;
await page.evaluate((y) => window.scrollTo(0, y), top - 32);
await page.screenshot({ path: output("palette.png") });

const shots: string[] = [];
for (const [index, { palette, ...copy }] of starters.entries()) {
	const colors = readyPalettes.find(({ name }) => name === palette)!.colors;
	const result = await client.callTool({
		name: "create_starter_site",
		arguments: { ...copy, palette: colors, features, seed: index + 3 },
	});
	const html = (result.content as { text: string }[])[0].text.match(/```html\n([\s\S]*?)\n```/)![1];
	// The second one shows the dark half of the same theme.
	await page.emulateMedia({ colorScheme: index === 1 ? "dark" : "light" });
	await page.setViewportSize({ width: 720, height: 900 });
	await page.goto("about:blank");
	await page.setContent(html);
	shots.push((await page.screenshot()).toString("base64"));
}
await page.setViewportSize({ width: 1120, height: 492 });
await page.setContent(
	`<body style="margin:0;padding:24px;display:flex;gap:20px;background:#09090b">${shots
		.map((data) => `<img src="data:image/png;base64,${data}" style="width:344px;border-radius:12px">`)
		.join("")}</body>`,
);
await page.waitForFunction(() => [...document.images].every((image) => image.complete));
await page.screenshot({ path: output("sites.png") });

await client.close();
await site.close();
