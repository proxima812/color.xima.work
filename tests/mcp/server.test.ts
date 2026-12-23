import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import path from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { getGradientsCssText } from "@/data/css-snippets";
import { contrastRatio, decodePalette, hexToOklch } from "@/lib/color";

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

const namesIn = (text: string) => [...text.matchAll(/^([a-z0-9-]+) \(/gm)].map((match) => match[1]);

describe("server", () => {
	test("introduces itself and documents every tool and argument", async () => {
		expect(client.getServerVersion()?.name).toBe("color-xima");
		expect(client.getInstructions()).toContain("search_gradients");
		const { tools } = await client.listTools();
		expect(tools.length).toBeGreaterThan(0);
		for (const tool of tools) {
			expect(tool.title, tool.name).toBeTruthy();
			expect(tool.description, tool.name).toBeTruthy();
		}
	});
});

describe("catalog tools", () => {
	test("search by words, tag and limit", async () => {
		const { text } = await call("search_gradients", { query: "siri halo", limit: 3 });
		expect(namesIn(text)[0]).toBe("glow-siri-halo");
		const conic = namesIn((await call("search_gradients", { tag: "conic", limit: 5 })).text);
		expect(conic).toHaveLength(5);
		expect(conic.every((name) => name.startsWith("conic-"))).toBe(true);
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

	test("a random palette can be repeated by its seed", async () => {
		const first = await call("generate_palette");
		const seed = Number(first.text.match(/Seed: (\d+)/)![1]);
		expect((await call("generate_palette", { seed })).text).toBe(first.text);
	});

	test("scale", async () => {
		const { text } = await call("create_scale", { color: "#7c3aed", name: "violet" });
		expect(text).toContain("--color-violet-600: #7c3aed;");
		expect(text).toContain("Your color is violet-600.");
	});

	test("contrast passes, fixes, or says it cannot be done", async () => {
		expect((await call("check_contrast", { foreground: "#000", background: "#fff" })).text).toContain("21.00:1, WCAG AAA. Passes");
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
		expect((await call("create_gradient", { colors, type: "conic", space: "oklch", name: "Hero BG" })).text).toContain(".hero-bg {");
		const mesh = await call("create_gradient", { colors, type: "mesh", seed: 4 });
		expect(mesh.text).toContain("background-color: #7c3aed;");
		expect((await call("create_gradient", { colors, type: "mesh", seed: 4 })).text).toBe(mesh.text);
	});

	test("bad input is an error the agent can act on", async () => {
		expect((await call("create_gradient", { colors: ["#fff"] })).isError).toBe(true);
		const bad = await call("create_scale", { color: "brandish" });
		expect(bad.isError).toBe(true);
		expect(bad.text).toContain("is not a color");
	});
});
