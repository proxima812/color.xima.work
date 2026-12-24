import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { Client } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { CLAUDE_CODE_INSTALL, CLAUDE_CODE_UPDATE, mcpTools } from "@/data/mcp";
import example from "@/data/mcp-example.json";
import { getGradientsCssText } from "@/data/css-snippets";
import { contrastRatio, decodeGradient, decodeMesh, decodePalette, gradientStyle, hexToOklch, toHex } from "@/lib/color";
import { askServer } from "../../scripts/mcp-example";

/** Talks to the server the way an editor does: a child process over stdio, started from another folder. */
const root = path.resolve(import.meta.dir, "../..");
const client = new Client({ name: "test", version: "1.0.0" });

beforeAll(async () => {
	await client.connect(
		new StdioClientTransport({ command: "bun", args: [path.join(root, "mcp/index.ts")], cwd: "/" }),
	);
}, 20_000);
afterAll(() => client.close());

interface Result {
	text: string;
	isError: boolean;
}

async function call(name: string, args: Record<string, unknown> = {}): Promise<Result> {
	const result = await client.callTool({ name, arguments: args });
	const text = (result.content as { type: string; text?: string }[]).map((part) => part.text ?? "").join("\n");
	return { text, isError: Boolean(result.isError) };
}

const namesIn = (text: string) => [...text.matchAll(/^(?:\d+\. )?([a-z0-9-]+) \(/gm)].map((match) => match[1]);

describe("server", () => {
	test("introduces itself and documents every tool and argument", async () => {
		expect(client.getServerVersion()?.name).toBe("color-xima");
		expect(client.getInstructions()).toContain("search_gradients");
		const { tools } = await client.listTools();
		// The site and the README describe exactly these.
		expect(mcpTools.map((tool) => tool.name).sort()).toEqual(tools.map((tool) => tool.name).sort() as never);
		const readme = await Bun.file(path.join(root, "README.md")).text();
		for (const tool of tools) {
			expect(readme).toContain(`| \`${tool.name}\` |`);
			expect(tool.title, tool.name).toBeTruthy();
			expect(tool.description, tool.name).toBeTruthy();
		}
	});
});

test("COLOR_XIMA_URL moves preview links to a local site", async () => {
	const local = new Client({ name: "test", version: "1.0.0" });
	await local.connect(
		new StdioClientTransport({
			command: "bun",
			args: [path.join(root, "mcp/index.ts")],
			env: { ...getDefaultEnvironment(), COLOR_XIMA_URL: "http://localhost:4321/" },
		}),
	);
	const result = await local.callTool({ name: "generate_palette", arguments: { base: "#7c3aed" } });
	expect(JSON.stringify(result.content)).toContain("http://localhost:4321/generator/palette/?colors=");
	await local.close();
}, 20_000);

test("the Claude Desktop extension unpacks and starts the way its manifest says", async () => {
	const folder = await mkdtemp(path.join(tmpdir(), "color-xima-"));
	const unzip = Bun.spawnSync(["unzip", "-q", path.join(root, "mcp/bundle/color-xima.mcpb"), "-d", folder]);
	expect(unzip.exitCode).toBe(0);
	const manifest = await Bun.file(path.join(folder, "manifest.json")).json();
	expect(await Bun.file(path.join(folder, manifest.icon)).exists()).toBe(true);
	const { command, args } = manifest.server.mcp_config;
	const extension = new Client({ name: "test", version: "1.0.0" });
	await extension.connect(
		new StdioClientTransport({ command, args: args.map((arg: string) => arg.replace("${__dirname}", folder)), cwd: "/" }),
	);
	const { tools } = await extension.listTools();
	expect(tools.map((tool) => tool.name).sort()).toEqual(manifest.tools.map((tool: { name: string }) => tool.name).sort());
	await extension.close();
	await rm(folder, { recursive: true });
}, 20_000);

test("the bundle works on plain Node, alone in an empty folder", async () => {
	const folder = await mkdtemp(path.join(tmpdir(), "color-xima-"));
	const file = path.join(folder, "mcp.mjs");
	await copyFile(path.join(root, "mcp/bundle/color-xima-mcp.mjs"), file);
	const bundled = new Client({ name: "test", version: "1.0.0" });
	await bundled.connect(new StdioClientTransport({ command: "node", args: [file], cwd: folder }));
	expect(await bundled.listTools()).toEqual(await client.listTools());
	const args = { name: "get_gradient", arguments: { name: "glow-siri-halo" } };
	expect((await bundled.callTool(args)).content).toEqual((await client.callTool(args)).content);
	await bundled.close();
	await rm(folder, { recursive: true });
}, 20_000);

test("the Claude Code plugin starts the same server from its own folder", async () => {
	const { name, plugins } = await Bun.file(path.join(root, ".claude-plugin/marketplace.json")).json();
	const folder = path.join(root, plugins[0].source);
	const plugin = await Bun.file(path.join(folder, ".claude-plugin/plugin.json")).json();
	expect([name, plugins[0].name, plugin.name]).toEqual(["color-xima", "color-xima", "color-xima"]);
	const { command, args } = plugin.mcpServers["color-xima"];
	const started = new Client({ name: "test", version: "1.0.0" });
	const inFolder = args.map((arg: string) => arg.replace("${CLAUDE_PLUGIN_ROOT}", folder));
	await started.connect(new StdioClientTransport({ command, args: inFolder, cwd: "/" }));
	expect(started.getServerVersion()?.name).toBe("color-xima");
	await started.close();
	const readme = await Bun.file(path.join(root, "README.md")).text();
	expect(readme).toContain(CLAUDE_CODE_INSTALL);
	expect(readme).toContain(CLAUDE_CODE_UPDATE);
}, 20_000);

test("--config prints settings that start the server", async () => {
	const file = path.join(root, "mcp/bundle/color-xima-mcp.mjs");
	const printed = Bun.spawnSync(["node", file, "--config"], { cwd: "/" }).stdout.toString();
	const { command, args } = JSON.parse(printed).mcpServers["color-xima"];
	expect(path.isAbsolute(command)).toBe(true);
	expect(args).toEqual([file]);
	const configured = new Client({ name: "test", version: "1.0.0" });
	await configured.connect(new StdioClientTransport({ command, args, env: {} }));
	expect(configured.getServerVersion()?.name).toBe("color-xima");
	await configured.close();
}, 20_000);

describe("catalog tools", () => {
	test("search by words, tag and limit", async () => {
		const { text } = await call("search_gradients", { query: "siri halo", limit: 3 });
		expect(namesIn(text)[0]).toBe("glow-siri-halo");
		const conic = namesIn((await call("search_gradients", { tag: "conic", limit: 5 })).text);
		expect(conic).toHaveLength(5);
		expect(conic.every((name) => name.startsWith("conic-"))).toBe(true);
		const { content } = await client.callTool({ name: "search_gradients", arguments: { query: "aurora" } });
		expect(JSON.stringify(content)).toContain('"mimeType":"image/png"');
	});

	test("ready palettes by business, with an edit link", async () => {
		const { text } = await call("search_palettes", { query: "bakery", limit: 2 });
		expect(text).toContain("Bakery morning (warm)");
		expect(text).toContain("/generator/palette/?colors=3b2314-a4501f-e8a24c-f6d9a8-fff8ec");
		expect((await call("search_palettes", { query: "zzzzqqq" })).text).toContain("generate_palette");
	});

	test("search by color finds gradients by what they look like", async () => {
		const { text } = await call("search_gradients", { colors: ["#4f46e5"], limit: 5 });
		expect(text).toContain("#4f46e5");
		const both = await call("search_gradients", { colors: ["#7c3aed", "#22d3ee"], limit: 1 });
		const hues = both.text.match(/#[0-9a-f]{6}/g)!.map((hex) => hexToOklch(hex).h);
		expect(hues.some((hue) => Math.abs(hue - 293) < 25)).toBe(true);
		expect(hues.some((hue) => Math.abs(hue - 211) < 25)).toBe(true);
	});

	test("a color word matches by hue, not only by name", async () => {
		const { text } = await call("search_gradients", { query: "purple", limit: 5 });
		const first = text.split("\n\n");
		expect(first).toHaveLength(5);
		for (const block of first) {
			const hues = block.match(/#[0-9a-f]{6}/g)!.map((hex) => hexToOklch(hex).h);
			expect(hues.some((hue) => hue > 270 && hue < 335)).toBe(true);
		}
	});

	test("dark means dark", async () => {
		const { text } = await call("search_gradients", { query: "dark hero", limit: 30 });
		expect(namesIn(text).length).toBeGreaterThan(10);
		const light = await call("search_gradients", { tone: "light", limit: 30 });
		expect(namesIn(text).filter((name) => namesIn(light.text).includes(name))).toEqual([]);
	});

	test("use case words match the picks in singular and plural", async () => {
		for (const query of ["button", "buttons"]) {
			expect((await call("search_gradients", { query, limit: 1 })).text).toContain("Buttons & badges");
		}
	});

	test("explains an empty result and a bad color", async () => {
		expect((await call("search_gradients", { query: "zzzzqqq" })).text).toContain("Nothing matches");
		const bad = await call("search_gradients", { colors: ["nope"] });
		expect(bad.isError).toBe(true);
		expect(bad.text).toContain('"nope" is not a color');
		const family = await call("search_gradients", { query: "zzzzqqq", tag: "mesh", limit: 3 });
		expect(family.text).toContain('No mesh gradient matches "zzzzqqq"');
		expect(family.text.match(/^\d\. mesh-/gm)).toHaveLength(3);
		const thing = await call("generate_palette", { base: "coffee" });
		expect(thing.isError).toBe(true);
		expect(thing.text).toContain('search_palettes, for example with query "coffee"');
		expect((await call("search_palettes", { query: "coffee" })).text).toContain("edit:");
	});

	test("code is the exact rule from the stylesheet, by name or class name", async () => {
		const { text } = await call("get_gradient", { name: "glow-siri-halo" });
		const rule = text.match(/```css\n([\s\S]*?)\n```/)![1];
		expect(getGradientsCssText()).toContain(rule.split("\n").slice(1, -1).join("\n"));
		expect((await call("get_gradient", { name: "radial-glow-siri-halo" })).text).toBe(text);
	});

	test("every web format returns code, native formats say why when they cannot", async () => {
		for (const format of ["tailwind", "react", "scss"]) {
			expect((await call("get_gradient", { name: "linear-arctic-glow", format })).text).toContain("```");
		}
		expect((await call("get_gradient", { name: "linear-arctic-glow", format: "swiftui" })).text).toContain("LinearGradient(");
		const conic = await call("get_gradient", { name: "conic-chrome-mirror", format: "flutter" });
		expect(conic.isError).toBe(true);
		expect(conic.text).toContain("Not expressible in Flutter");
	});

	test("a wrong name suggests real ones", async () => {
		const result = await call("get_gradient", { name: "siri-halo" });
		expect(result.isError).toBe(true);
		expect(result.text).toContain("glow-siri-halo");
	});

	test("collections list every tag and pick", async () => {
		const { text } = await call("list_collections");
		expect(text).toContain("- mesh: ");
		expect(text).toContain("Hero backgrounds");
	});
});

describe("color tools", () => {
	test("a palette keeps the brand color and links to the same colors in the editor", async () => {
		const { text } = await call("generate_palette", { base: "tomato", harmony: "triadic", size: 6, name: "Acme" });
		expect(text).toContain("--acme-6:");
		const link = new URL(text.match(/https:\S+/)![0]);
		const colors = decodePalette(link.searchParams.get("colors"))!;
		expect(colors).toHaveLength(6);
		expect(colors).toContain("#ff6347");
		for (const color of colors) expect(text).toContain(`: ${color};`);
	});

	test("palettes come with a picture of the same colors", async () => {
		/** Colors in the middle of every swatch, row by row, read back from the PNG itself. */
		const swatches = async (name: string, args: Record<string, unknown>, perRow: number[]) => {
			const { content } = await client.callTool({ name, arguments: args });
			const image = (content as { type: string; data?: string; mimeType?: string }[]).find(({ type }) => type === "image")!;
			expect(image.mimeType).toBe("image/png");
			const png = Buffer.from(image.data!, "base64");
			const width = png.readUInt32BE(16);
			const chunkAt = (type: string) => {
				const at = png.indexOf(type, 0, "latin1");
				return png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4));
			};
			const pixels = inflateSync(chunkAt("IDAT"));
			const table = chunkAt("PLTE");
			expect(pixels).toHaveLength((width + 1) * png.readUInt32BE(20));
			return perRow.map((count, row) =>
				Array.from({ length: count }, (_, index) => {
					const x = Math.floor(width - 480 + ((index + 0.5) * 480) / count);
					const entry = pixels[(row * 64 + 28) * (width + 1) + 1 + x];
					return `#${table.subarray(entry * 3, entry * 3 + 3).toString("hex")}`;
				}),
			);
		};
		const bakery = ["#3b2314", "#a4501f", "#e8a24c", "#f6d9a8", "#fff8ec"];
		expect((await swatches("search_palettes", { query: "bakery", limit: 3 }, [5, 5, 5]))[0]).toEqual(bakery);
		expect((await swatches("generate_palette", { base: "#7c3aed", size: 7 }, [7]))[0]).toContain("#7c3aed");
		expect((await swatches("adjust_palette", { colors: bakery, hue: 90 }, [5, 5]))[0]).toEqual(bakery);
		expect((await swatches("create_scale", { color: "#0f766e" }, [11]))[0]).toContain("#0f766e");
	});

	test("adjusts a palette and leaves the kept color alone", async () => {
		const colors = ["#132154", "#78238e", "#7c3aed", "#f48ecd", "#e2edf6"];
		const { text } = await call("adjust_palette", { colors, keep: ["#7C3AED"], warmth: 40, vividness: -30 });
		const after = text.match(/After:\s+(.+)/)![1].split(" ");
		expect(after).toHaveLength(5);
		expect(after[2]).toBe("#7c3aed");
		expect(after.filter((color, index) => color !== colors[index])).toHaveLength(4);
		expect(hexToOklch(after[1]).c).toBeLessThan(hexToOklch(colors[1]).c);
		expect(decodePalette(new URL(text.match(/https:\S+colors=\S+/)![0]).searchParams.get("colors"))).toEqual(after);

		expect((await call("adjust_palette", { colors })).isError).toBe(true);
		expect((await call("adjust_palette", { colors, keep: ["#ffffff"], hue: 20 })).text).toContain("not in the palette");
	});

	test("several options to choose from, each can be asked for again", async () => {
		const listed = (text: string) => [...text.matchAll(/^\d\. (#.+)$/gm)].map((match) => match[1].split(" "));
		const options = await call("generate_palette", { base: "#0f766e", options: 4 });
		const palettes = listed(options.text);
		expect(new Set(palettes.map(String)).size).toBe(4);
		for (const palette of palettes) expect(palette).toContain("#0f766e");
		const last = options.text.match(/harmony: (\S+)/g)![3].slice(9);
		expect((await call("generate_palette", { base: "#0f766e", harmony: last })).text).toContain(`${palettes[3][1]}  near`);
		const random = await call("generate_palette", { options: 3, seed: 7 });
		expect(listed(random.text)).toHaveLength(3);
		expect((await call("generate_palette", { seed: 9 })).text).toContain(`${listed(random.text)[2][1]}  near`);
		expect(listed((await call("generate_palette", { base: "#808080", options: 6 })).text).length).toBeGreaterThan(0);
	});

	test("the link to edit a palette remembers the brand color", async () => {
		for (const base of ["#0f766e", "#ff5a1f"]) {
			const color = `&color=${base.slice(1)}`;
			expect((await call("generate_palette", { base })).text).toMatch(new RegExp(`Edit in the browser: \\S+${color}`));
			expect((await call("generate_palette", { base, options: 2 })).text).toMatch(new RegExp(`edit: \\S+${color}`));
		}
		expect((await call("generate_palette", { seed: 7 })).text).not.toContain("&color=");
	});

	test("a random palette can be repeated by its seed", async () => {
		const first = await call("generate_palette");
		const seed = Number(first.text.match(/Seed: (\d+)/)![1]);
		expect((await call("generate_palette", { seed })).text).toBe(first.text);
	});

	test("scale", async () => {
		const { text } = await call("create_scale", { color: "#7c3aed", name: "violet" });
		expect(text).toContain("--color-violet-600: #7c3aed;");
		expect(text).toContain("Your color is violet-600.");
		expect(text).toContain("/generator/scale/?color=7c3aed&name=violet");
	});

	test("contrast passes, fixes, or says it cannot be done", async () => {
		expect((await call("check_contrast", { foreground: "#000", background: "#fff" })).text).toContain("/generator/contrast/?text=000000&background=ffffff");
		expect((await call("check_contrast", { foreground: "#000", background: "#fff" })).text).toContain("21.00:1, WCAG AAA. Passes");
		// White at 60% on black is #999999, not white.
		const dim = (await call("check_contrast", { foreground: "rgb(255 255 255 / 60%)", background: "#000" })).text;
		expect(dim).toContain("looks like #999999 here");
		expect(dim).toContain("7.37:1");
		const glass = await call("check_contrast", { foreground: "#fff", background: "#7c3aed80" });
		expect(glass.isError).toBe(true);
		expect(glass.text).toContain("see-through");
		const low = await call("check_contrast", { foreground: "#a78bfa", background: "#ffffff" });
		const fixed = low.text.match(/passes: (#[0-9a-f]{6})/)![1];
		expect(contrastRatio(fixed, "#ffffff")).toBeGreaterThanOrEqual(4.5);
		expect((await call("check_contrast", { foreground: "#777", background: "#808080", target: 7 })).text).toContain("change the background");
	});

	test("convert", async () => {
		const { text } = await call("convert_color", { color: "rebeccapurple" });
		expect(text).toContain("hex: #663399");
		expect(text).toContain("rgb: rgb(102 51 153)");
	});

	test("gradients of every type", async () => {
		const colors = ["#7c3aed", "#22d3ee"];
		expect((await call("create_gradient", { colors, format: "tailwind" })).text).toContain("bg-[linear-gradient(135deg,#7c3aed_0%,#22d3ee_100%)]");
		const { text } = await call("create_gradient", { colors, type: "radial" });
		const link = new URL(text.match(/https:\S+/)![0]);
		expect(text).toContain(gradientStyle(decodeGradient(link.search)).backgroundImage);
		expect((await call("create_gradient", { colors, type: "conic", space: "oklch", name: "Hero BG" })).text).toContain(".hero-bg {");
		const mesh = await call("create_gradient", { colors, type: "mesh", seed: 4 });
		expect(mesh.text).toContain("background-color: #7c3aed;");
		const linked = decodeMesh(new URL(mesh.text.match(/https:\S+mesh\S+/)![0]).search)!;
		expect(linked.points.map((point) => point.color)).toEqual(colors.map((color) => toHex(color)!));
		expect((await call("create_gradient", { colors, type: "mesh", seed: 4 })).text).toBe(mesh.text);
	});

	test("bad input is an error the agent can act on", async () => {
		expect((await call("create_gradient", { colors: ["#fff"] })).isError).toBe(true);
		const bad = await call("create_scale", { color: "brandish" });
		expect(bad.isError).toBe(true);
		expect(bad.text).toContain("is not a color");
	});
});

describe("site tools", () => {
	const site = {
		name: "Acme <Tools>",
		headline: "Sharpen every blade",
		tagline: 'A "simple" whetstone & guide.',
		brand: "#7c3aed",
		features: [{ title: "Fast", text: "Two minutes per knife." }],
	};
	const htmlOf = (text: string) => text.match(/```html\n([\s\S]*?)\n```/)![1];

	test("theme", async () => {
		const { text } = await call("create_theme", { brand: "#1e1b4b", format: "tailwind" });
		expect(text).toContain("--primary: #1e1b4b;");
		expect(text).toContain("--color-primary: var(--primary);");
		expect(text).toContain("In dark mode primary is #");
		expect((await call("create_theme", { brand: "#7c3aed", dark_mode: "media" })).text).toContain("prefers-color-scheme: dark");
		const square = (await call("create_theme", { brand: "#7c3aed", radius: 0 })).text;
		expect(square).toContain("--radius: 0rem;");
		expect(square).toContain("&radius=0");
	});

	test("a theme for the shadcn CLI holds every token, with real colors", async () => {
		const { text } = await call("create_theme", { brand: "#0f766e", format: "shadcn", radius: 0.5 });
		expect(text).toContain("npx shadcn@latest add ./theme.json");
		expect(text).toContain("npx shadcn@latest init");
		expect(text).toMatch(/3\.\d\d:1 in the dark theme\. .*text-link/);
		const item = JSON.parse(text.match(/```json\n([\s\S]*?)\n```/)![1]);
		expect(item.type).toBe("registry:theme");
		expect(item.cssVars.light).toMatchObject({ radius: "0.5rem", primary: "#0f766e", "sidebar-primary": "#0f766e" });
		expect(Object.keys(item.cssVars.dark).sort()).toEqual(Object.keys(item.cssVars.light).filter((key) => key !== "radius").sort());
		for (const value of Object.values(item.cssVars.dark)) expect(value).toMatch(/^#[0-9a-f]{6}$/);
	});

	test("a chosen palette colors the theme and the site", async () => {
		const palette = ["#3b2314", "#a4501f", "#e8a24c", "#f6d9a8", "#fff8ec"];
		const { text } = await call("create_theme", { palette });
		expect(text).toContain("--background: #fff8ec;");
		expect(text).toContain("--primary: #a4501f;");
		expect(text).toContain("/generator/theme/?color=a4501f&colors=3b2314-a4501f-e8a24c-f6d9a8-fff8ec");
		const { brand: _, ...copy } = site;
		const html = htmlOf((await call("create_starter_site", { ...copy, palette, seed: 1 })).text);
		expect(html).toContain("--foreground: #3b2314;");
		expect(html).toContain("#e8a24c");
		expect((await call("create_starter_site", copy)).isError).toBe(true);
	});

	for (const brand of ["#0f766e", "#ff5a1f"]) {
		test(`${brand} stays the main color from the palette to the site`, async () => {
			/** Follows a theme link the way the theme page reads it. */
			const linked = (text: string) =>
				[...text.matchAll(/https:\S+\/generator\/theme\/\S+/g)].map(([link]) => {
					const { searchParams } = new URL(link);
					return { color: `#${searchParams.get("color")}`, palette: decodePalette(searchParams.get("colors"))! };
				});
			const { text: options } = await call("generate_palette", { base: brand, options: 6 });
			const { text: single } = await call("generate_palette", { base: brand });
			const themes = [...linked(options), ...linked(single)];
			expect(themes).toHaveLength(7);
			for (const text of [options, single]) expect(text).toContain(`pass brand: ${brand}`);
			for (const { color, palette } of themes) {
				expect(color).toBe(brand);
				expect(palette).toContain(brand);
				const { text } = await call("create_theme", { brand, palette });
				expect(text).toContain(`--primary: ${brand};`);
				expect(text).not.toContain("No brand was given");
				expect(linked(text)).toEqual([{ color: brand, palette }]);
			}
			const { palette } = themes[0];
			const { text: page } = await call("create_starter_site", { ...site, brand, palette, seed: 1 });
			expect(htmlOf(page)).toContain(`--primary: ${brand};`);
			expect(page).not.toContain("No brand was given");

			// Without the brand another color leads, so the answer has to say it.
			const { brand: _, ...copy } = site;
			for (const { text } of [await call("create_theme", { palette }), await call("create_starter_site", { ...copy, palette })]) {
				expect(text).not.toContain(`--primary: ${brand};`);
				expect(text).toContain("No brand was given");
			}
		});
	}

	test("the exchange on /mcp/ is what the server answers today", async () => {
		const { html, ...now } = await askServer(async (name, args) => (await client.callTool({ name, arguments: args })).content as never);
		const { width: _, height: __, ...shown } = example;
		expect(shown, "Run `bun run mcp:example` and commit the result").toEqual(now);
		expect(html).toContain("--background: #fff7f9;");
	});

	test("starter site escapes copy and is self-contained", async () => {
		const { text } = await call("create_starter_site", { ...site, seed: 1 });
		const html = htmlOf(text);
		expect(html).toStartWith("<!doctype html>");
		expect(html).toContain("<title>Acme &lt;Tools&gt;</title>");
		expect(html).toContain('content="A &quot;simple&quot; whetstone &amp; guide."');
		expect(html).not.toMatch(/https?:/);
	});

	test("starter site grows steps, questions and a contact, and refuses an unsafe link", async () => {
		const contact = { headline: "Write to us", text: "We answer the same day.", action: "Email", link: "hi@acme.test" };
		const more = {
			steps: [{ title: "Wet the stone", text: "Two minutes." }],
			faq: [{ question: "Is it <safe>?", answer: "Yes." }],
			contact,
		};
		const html = htmlOf((await call("create_starter_site", { ...site, ...more, seed: 1 })).text);
		expect(html).toContain('<a class="button" href="mailto:hi@acme.test">Email</a>');
		expect(html).toContain("<summary>Is it &lt;safe&gt;?</summary>");
		// The menu and the main button lead to sections that exist.
		const ids = [...html.matchAll(/href="#([a-z]+)"/g)].map((match) => match[1]);
		expect(ids).toEqual(["features", "steps", "faq", "contact", "contact"]);
		for (const id of ids) expect(html).toContain(`id="${id}"`);

		const plain = htmlOf((await call("create_starter_site", { ...site, seed: 1 })).text);
		expect(plain).not.toContain("<details>");
		// The label names the place it leads to.
		expect(plain).toContain('href="#features">See the features</a>');
		const guided = htmlOf((await call("create_starter_site", { ...site, steps: more.steps, seed: 1 })).text);
		expect(guided).toContain('href="#steps">See how it works</a>');
		for (const link of ["javascript:alert(1)", "just call"]) {
			const refused = await call("create_starter_site", { ...site, contact: { ...contact, link } });
			expect(refused.isError, link).toBe(true);
			expect(refused.text).toContain("is not a contact link");
		}
	});

	test("starter site takes a catalog gradient, and rejects an unknown one", async () => {
		const { text } = await call("create_starter_site", { ...site, gradient: "glow-siri-halo" });
		const { text: gradient } = await call("get_gradient", { name: "glow-siri-halo" });
		const firstStop = gradient.match(/radial-gradient\([^#]*#[0-9a-fA-F]{6}|rgba\([^)]*\)/)![0];
		expect(htmlOf(text)).toContain(firstStop.trim().split("\n")[0]);
		expect((await call("create_starter_site", { ...site, gradient: "nope" })).isError).toBe(true);

		// Orange leads here, so the green that would turn it brown stays out of the picture, and so does the text color.
		const contrasting = ["#33163a", "#0f766e", "#db4b1f", "#f985e0", "#c6f7ef"];
		const mixed = htmlOf((await call("create_starter_site", { ...site, brand: undefined, palette: contrasting, seed: 3 })).text);
		const picture = mixed.match(/background-image: [^;]+/)![0];
		expect(picture).toContain("#f985e0");
		expect(picture).not.toContain("#0f766e");
		expect(picture).not.toContain("#33163a");

		// Darker relatives of a light brand are brown and olive, and white alone would look like a picture that failed to load.
		for (const [brand, palette] of [["#facc15"], ["#fef9c3"], ["#fafafa"], ["#facc15", ["#3a1e13", "#72460d", "#269c1b", "#afc229", "#facc15"]]] as const) {
			const light = htmlOf((await call("create_starter_site", { ...site, brand, palette, seed: 1 })).text);
			const colors = light.match(/background-image: [^;]+/)![0].match(/#[0-9a-f]{6}/g)!.map((hex) => hexToOklch(hex).l);
			expect(Math.min(...colors), brand).toBeGreaterThan(0.7);
			expect(Math.min(...colors), brand).toBeLessThan(0.9);
		}

		const dark = htmlOf((await call("create_starter_site", { ...site, appearance: "dark" })).text);
		expect(dark).not.toContain("prefers-color-scheme");
		expect(dark).toContain("color-scheme: dark;");
		expect(hexToOklch(dark.match(/--background: (#\w+)/)![1]).l).toBeLessThan(0.3);
	});

	test("names survive spaces and other alphabets", async () => {
		expect((await call("get_gradient", { name: "Glow Siri Halo" })).text).toContain("radial-gradient");
		expect((await call("create_scale", { color: "#0f766e", name: "Моя марка" })).text).toContain("--color-brand-700: #0f766e;");
		expect((await call("generate_palette", { base: "#0f766e", name: "Моя" })).text).toContain("--palette-1:");
	});

	test("the build_site prompt adapts to a known color", async () => {
		const { prompts } = await client.listPrompts();
		expect(prompts.map((prompt) => prompt.name)).toContain("build_site");
		const textOf = async (args: Record<string, string>) => {
			const { messages } = await client.getPrompt({ name: "build_site", arguments: args });
			return (messages[0].content as { text: string }).text;
		};
		expect(await textOf({ project: "a bakery", color: "tomato" })).toContain("pass brand: tomato every time you call create_theme or create_starter_site");
		expect(await textOf({ project: "a bakery" })).toContain("no brand color yet");
	});
});
