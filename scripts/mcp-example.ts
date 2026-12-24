/**
 * The conversation at the top of `/mcp/`: asks the real server and keeps its answers, so the page shows nothing made up.
 * Usage: `bun run mcp:example`. Needs Chrome. A test in tests/mcp fails when the server starts to answer differently.
 */
import path from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { chromium } from "playwright-core";
import sharp from "sharp";

const root = path.resolve(import.meta.dir, "..");
const WIDTH = 880;
const HEIGHT = 840;

type Call = (name: string, args: Record<string, unknown>) => Promise<{ type: string; text?: string; data?: string }[]>;

/** Both calls an agent makes here. The words of the page are the agent's part. */
export async function askServer(call: Call) {
	const found = await call("search_palettes", { query: "bakery", limit: 3 });
	const answer = found.map(({ text }) => text).filter(Boolean).join("\n\n");
	const picture = found.find(({ type }) => type === "image")!.data!;
	const chosen = answer.match(/^2\. .+\n {2}colors: (.+)$/m)![1].split(" ");
	const [{ text }] = await call("create_starter_site", {
		name: "Crumb & Co",
		headline: "Cakes for small and big days",
		tagline: "Birthday cakes, macarons and buns from a small corner bakery.",
		palette: chosen,
		action: "How to order",
		features: [
			{ title: "Baked to order", text: "Every cake is made for the day you need it." },
			{ title: "Your words on top", text: "Tell us the name and the wish, we write it." },
		],
		steps: [
			{ title: "Pick a cake", text: "Choose the size and the filling." },
			{ title: "Name the day", text: "We bake it that morning." },
		],
		appearance: "light",
		seed: 3,
	});
	const html = text!.match(/```html\n([\s\S]*?)\n```/)![1];
	return { answer, picture, html, page: new Bun.CryptoHasher("sha256").update(html).digest("hex").slice(0, 16) };
}

if (import.meta.main) {
	const client = new Client({ name: "example", version: "1.0.0" });
	await client.connect(new StdioClientTransport({ command: "bun", args: [path.join(root, "mcp/index.ts")] }));
	const { html, ...example } = await askServer(async (name, args) => (await client.callTool({ name, arguments: args })).content as Awaited<ReturnType<Call>>);
	await client.close();

	const browser = await chromium.launch({ channel: "chrome" });
	const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
	await page.setContent(html);
	const image = await sharp(await page.screenshot()).webp({ quality: 90 }).toBuffer();
	await browser.close();
	await Bun.write(path.join(root, "public/mcp-example.webp"), image);
	await Bun.write(path.join(root, "src/data/mcp-example.json"), `${JSON.stringify({ ...example, width: WIDTH, height: HEIGHT }, null, "\t")}\n`);
	console.log(`The example on /mcp/ is saved, the picture of the page is ${Math.round(image.length / 1024)} KB.`);
}
