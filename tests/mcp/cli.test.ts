import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { searchPalettes } from "@/data/palettes";
import { contrastRatio, createPalette, createScale, createTheme, encodePalette, formatTheme, shadcnItem } from "@/lib/color";
import { searchCatalog } from "../../mcp/catalog";
import { createPainter } from "../../mcp/terminal";

/** Runs the command line the way people do: the npm package unpacked into node_modules, on plain Node. */
const root = path.resolve(import.meta.dir, "../..");
const ESCAPE = "\x1b[";
// Tests run side by side and wait for each other's processes, so a small CI machine needs time.
setDefaultTimeout(90_000);
let folder: string;
let bin: string;

/** Node and the program read these; the machine that runs the tests must not decide the result. */
const cleanEnv = Object.fromEntries(
	Object.entries(process.env).filter(([name]) => !["NO_COLOR", "FORCE_COLOR", "npm_command", "CI", "TMUX"].includes(name)),
);

beforeAll(async () => {
	folder = await realpath(await mkdtemp(path.join(tmpdir(), "color-xima-")));
	const pack = Bun.spawnSync(["npm", "pack", path.join(root, "mcp/bundle"), "--silent"], { cwd: folder });
	const target = path.join(folder, "node_modules/color-xima");
	await mkdir(target, { recursive: true });
	const unpack = Bun.spawnSync(["tar", "-xzf", pack.stdout.toString().trim(), "--strip-components=1", "-C", target], { cwd: folder });
	expect(unpack.exitCode).toBe(0);
	const { bin: bins } = await Bun.file(path.join(target, "package.json")).json();
	bin = path.join(target, bins["color-xima"]);
});
afterAll(() => rm(folder, { recursive: true }));

/** As many processes at once as the machine has cores. */
const queues: Promise<unknown>[] = Array.from({ length: availableParallelism() }, () => Promise.resolve());
let turn = 0;
function inTurn<T>(task: () => Promise<T>): Promise<T> {
	const slot = turn++ % queues.length;
	const result = queues[slot].then(task);
	queues[slot] = result.catch(() => {});
	return result;
}

const run = (args: string[]) => inTurn(() => runNow(args));
/** On a busy machine Bun's terminal sometimes closes without passing anything on, so nothing at all is worth another try. */
const runInTerminal = (args: string[], env?: Record<string, string>) =>
	inTurn(async () => {
		let result = await runInTerminalNow(args, env);
		for (let tries = 1; !result.shown && tries < 4; tries++) result = await runInTerminalNow(args, env);
		return result;
	});

async function runNow(args: string[]) {
	const child = Bun.spawn(["node", bin, ...args], { cwd: folder, env: cleanEnv, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
	const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
	return { out, err, code };
}

/** Runs inside a pseudo terminal, where both outputs and the input are a person's. */
async function runInTerminalNow(args: string[], env: Record<string, string> = {}) {
	let shown = "";
	const ended = Promise.withResolvers<void>();
	const child = Bun.spawn(["node", bin, ...args], {
		cwd: folder,
		env: { ...cleanEnv, TERM: "xterm-256color", COLORTERM: "truecolor", ...env },
		terminal: {
			cols: 200,
			rows: 50,
			data: (_terminal, data) => void (shown += Buffer.from(data).toString()),
			exit: () => ended.resolve(),
		},
	});
	const code = await child.exited;
	// The last output can arrive after the process has ended.
	await Promise.race([ended.promise, Bun.sleep(5000)]);
	child.terminal?.close();
	return { shown, code };
}

describe.concurrent("package", () => {
	test("holds only what it needs, and says what npm shows", async () => {
		const files = [...new Bun.Glob("**/*").scanSync({ cwd: path.dirname(bin), dot: true })].sort();
		expect(files).toEqual(["LICENSE", "README.md", "THIRD_PARTY_LICENSES.txt", "color-xima-mcp.mjs", "package.json"]);
		const { version } = await Bun.file(path.join(root, "package.json")).json();
		const packed = await Bun.file(path.join(path.dirname(bin), "package.json")).json();
		expect(packed).toMatchObject({ name: "color-xima", version, license: "MIT", engines: { node: ">=20" } });
		expect(packed.dependencies).toBeUndefined();
		expect((await run(["--version"])).out.trim()).toBe(version);
	});

	test("the readme and the help name every command", async () => {
		const readme = await Bun.file(path.join(path.dirname(bin), "README.md")).text();
		const { out, code } = await run(["--help"]);
		expect(code).toBe(0);
		const usages = [...out.matchAll(/^ {2}([a-z]+(?: [[<][^\]>]+[\]>])*) {2,}[A-Z]/gm)].map((match) => match[1]);
		expect(usages).toContain("mcp");
		expect(usages).toHaveLength(8);
		for (const usage of usages) expect(readme).toContain(`| \`${usage}\` |`);
	});

	test.each(["palette", "palettes", "gradients", "gradient", "theme", "scale", "contrast"])("every example in the help of %s works", async (name) => {
		const [{ out }, viaHelp] = await Promise.all([run([name, "--help"]), run(["help", name])]);
		expect(viaHelp.out).toBe(out);
		const examples = out.split("Examples:\n")[1].trim().split("\n");
		expect(examples.length).toBeGreaterThan(1);
		await Promise.all(
			examples.map(async (example) => {
				const args = example.trim().replace(/^color-xima /, "").replace(/ > \S+$/, "").match(/"[^"]*"|\S+/g)!;
				const { out, code } = await run(args.map((arg) => arg.replaceAll('"', "")));
				expect(out, example).not.toBe("");
				// Both contrast examples show a pair that is too weak.
				expect(code, example).toBe(name === "contrast" ? 1 : 0);
			}),
		);
	});
});

describe.concurrent("commands give the answers of the site", () => {
	test("palette", async () => {
		const { out, code } = await run(["palette", "#a4501f"]);
		expect(code).toBe(0);
		expect([...(out.match(/^#[0-9a-f]{6}/gm) ?? [])]).toEqual(createPalette("#a4501f"));
		const triad = await run(["palette", "dark", "green", "--size=3", "--harmony", "triadic", "--json"]);
		expect(JSON.parse(triad.out).colors).toEqual(createPalette("darkgreen", "triadic", 3));
		expect((await run(["palette", "a4501f", "--format", "css", "--name", "brand"])).out).toStartWith(":root {\n  --brand-1: #");
	});

	test.each(["#0f766e", "#ff5a1f"])("%s stays the main color when its palette becomes a theme", async (brand) => {
		const { out } = await run(["palette", brand]);
		const code = encodePalette(createPalette(brand));
		const link = `/generator/theme/?color=${brand.slice(1)}&colors=${code}`;
		expect(out).toContain(link);
		expect(JSON.parse((await run(["palette", brand, "--json"])).out).themeUrl).toEndWith(link);
		// The printed command, as a person would copy it.
		const args = out.match(/Get that theme: color-xima (.+)/)![1].split(" ");
		const theme = await run(args);
		expect(theme.out).toContain(`--primary: ${brand};`);
		expect(theme.err).toContain(link);
		expect(theme.err).not.toContain("picked from the palette");
		expect((await run(args.slice(0, args.indexOf("--brand")))).err).toContain("picked from the palette. For your own color add --brand.");
	});

	test("a random palette can be repeated by its seed", async () => {
		const first = JSON.parse((await run(["palette", "--json"])).out);
		expect(JSON.parse((await run(["palette", "--json", "--seed", String(first.seed)])).out)).toEqual(first);
		expect((await run(["palette", "--seed", String(first.seed)])).out).toContain(`--seed ${first.seed}`);
	});

	test("palettes and gradients keep the shared ranking", async () => {
		const palettes = JSON.parse((await run(["palettes", "dark", "luxury", "--json"])).out);
		expect(palettes.map((item: { name: string }) => item.name)).toEqual(
			searchPalettes({ query: "dark luxury" }).slice(0, 5).map((item) => item.name),
		);
		const gradients = JSON.parse((await run(["gradients", "purple", "aurora", "--limit", "4", "--json"])).out);
		expect(gradients.map((item: { name: string }) => item.name)).toEqual(
			searchCatalog({ query: "purple aurora", limit: 4 }).map((item) => item.name),
		);
		const two = (await run(["gradients", "--color", "#7c3aed", "--color", "cyan", "--limit", "1", "--json"])).out;
		expect(JSON.parse(two)[0].name).toBe(searchCatalog({ colors: ["#7c3aed", "cyan"], limit: 1 })[0].name);
	});

	test("gradient prints only code on stdout", async () => {
		const [item] = searchCatalog({ query: "glow siri halo", limit: 1 });
		const css = await run(["gradient", "Glow", "Siri", "Halo"]);
		expect(css.out).toBe(`${item.snippets.css}\n`);
		expect(css.err).toContain("/gradient/glow-siri-halo/");
		expect((await run(["gradient", item.name, "--format", "tailwind"])).out).toBe(`${item.snippets.tailwind}\n`);
	});

	test("theme prints only code on stdout", async () => {
		const theme = createTheme("#0f766e");
		expect((await run(["theme", "#0f766e"])).out).toBe(`${formatTheme(theme, "css")}\n`);
		expect((await run(["theme", "0f766e", "--format", "tailwind", "--radius", "0.5"])).out).toBe(`${formatTheme(theme, "tailwind", { radius: 0.5 })}\n`);
		const shadcn = await run(["theme", "#0f766e", "--format", "shadcn"]);
		expect(JSON.parse(shadcn.out)).toEqual(shadcnItem(theme));
		expect(shadcn.err).toContain("npx shadcn@latest add ./theme.json");
		const palette = (await run(["theme", "#3b2314", "#a4501f", "#e8a24c", "#f6d9a8", "#fff8ec"])).out;
		expect(palette).toContain("--background: #fff8ec;");
		expect(palette).toContain("--primary: #a4501f;");
	});

	test("scale", async () => {
		expect(JSON.parse((await run(["scale", "#7c3aed", "--json"])).out).steps).toEqual(createScale("#7c3aed"));
		expect((await run(["scale", "#7c3aed", "--name", "violet"])).out).toContain("--color-violet-600: #7c3aed;");
	});

	test("contrast tells by exit code whether it passes", async () => {
		expect(await run(["contrast", "#000", "#fff"])).toMatchObject({ code: 0, out: expect.stringContaining("21.00:1, WCAG AAA. Passes 4.5:1.") });
		const low = await run(["contrast", "#777", "white", "--json"]);
		expect(low.code).toBe(1);
		const { passes, suggestion } = JSON.parse(low.out);
		expect(passes).toBe(false);
		expect(contrastRatio(suggestion.color, "#fff")).toBeGreaterThanOrEqual(4.5);
		expect((await run(["contrast", "#777", "white", "--target", "3"])).code).toBe(0);
	});
});

describe.concurrent("mistakes", () => {
	test.each([
		[["bogus"], "Commands: palette, palettes"],
		[["#a4501f"], 'palette "#a4501f"'],
		[["constructor"], "There is no command"],
		[["palette", "bakery"], "color-xima palettes bakery"],
		[["palette", "#zzz"], "color-xima palettes\n"],
		[["palette", "--colour", "red"], "has no option --colour. It has --harmony"],
		[["palette", "red", "--size", "99"], "from 2 to 10"],
		[["palette", "red", "--harmony", "nice"], "Use one of: analogous"],
		[["palette", "red", "--size"], "--size needs a value"],
		[["gradient"], "Which gradient?"],
		[["gradient", "siri"], "Similar: "],
		[["theme"], "in quotes"],
		[["theme", "red", "brandish"], '"brandish" is not a color'],
		[["scale"], "in quotes"],
		[["contrast", "red"], "Give two colors"],
		[["contrast", "#fff", "#7c3aed80"], "see-through"],
	])("%p", async (args, message) => {
		const { out, err, code } = await run(args);
		expect(code).toBe(2);
		expect(out).toBe("");
		expect(err).toContain(message);
		expect(err).not.toContain("    at ");
	});

	test("nothing found is exit code 1, and still valid JSON", async () => {
		expect(await run(["gradients", "zzzzqq"])).toMatchObject({ code: 1, out: "", err: expect.stringContaining("Nothing matches") });
		expect(await run(["palettes", "zzzzqq", "--json"])).toMatchObject({ code: 1, out: "[]\n" });
	});
});

describe.concurrent("colors", () => {
	const commands = [["palette", "red"], ["palettes", "bakery"], ["gradients", "blue"], ["gradient", "glow-siri-halo"], ["theme", "red"], ["scale", "red"], ["contrast", "red", "white"]];

	test("a pipe gets no escape codes", async () => {
		const results = await Promise.all(commands.map((args) => run(args)));
		for (const { out, err } of results) expect(out + err).not.toContain(ESCAPE);
	});

	test("a terminal shows the real colors, unless NO_COLOR is set", async () => {
		const shown = await Promise.all(commands.map((args) => runInTerminal(args)));
		const plain = await Promise.all(commands.map((args) => runInTerminal(args, { NO_COLOR: "1" })));
		for (const [index, [name]] of commands.entries()) {
			expect(shown[index].shown, name).toContain(`${ESCAPE}48;2;`);
			expect(plain[index].shown, name).not.toBe("");
			expect(plain[index].shown, name).not.toContain(ESCAPE);
		}
		expect((await runInTerminal(["palette", "#ff0000"])).shown).toContain(`${ESCAPE}48;2;255;0;0;`);
	});

	test("256 colors where there is no truecolor, plain text where there is less", async () => {
		const terminal = (depth: number) => createPainter({ isTTY: true, getColorDepth: () => depth }, {});
		expect(terminal(8).chip("x", "#ff0000", "#ffffff")).toBe(`${ESCAPE}48;5;196;38;5;231mx${ESCAPE}0m`);
		expect(terminal(8).chip("x", "#808080", "#000000")).toBe(`${ESCAPE}48;5;244;38;5;16mx${ESCAPE}0m`);
		expect(terminal(4).chip("x", "#ff0000")).toBe("x");
		expect(terminal(4).strip(["#ff0000", "#0000ff"])).toBe("");
	});
});

describe.concurrent("MCP server", () => {
	async function serverName(args: string[]) {
		const client = new Client({ name: "test", version: "1.0.0" });
		await client.connect(new StdioClientTransport({ command: "node", args: [bin, ...args], cwd: folder }));
		const { tools } = await client.listTools();
		const result = await client.callTool({ name: "create_scale", arguments: { color: "#7c3aed" } });
		const name = client.getServerVersion()?.name;
		await client.close();
		expect(JSON.stringify(result.content)).toContain("--color-brand-600: #7c3aed;");
		return `${name} ${tools.length > 5}`;
	}

	// Files and plugins that people installed before the commands existed start it with no arguments.
	test.each([[[]], [["mcp"]], [["--stdio"]]])("starts with %p over a pipe", async (args: string[]) => {
		expect(await serverName(args)).toBe("color-xima true");
	});

	test("no arguments in a terminal show help and end", async () => {
		const { shown, code } = await runInTerminal([]);
		expect(code).toBe(0);
		expect(shown).toContain("Usage: color-xima <command>");
		expect(shown).toContain("claude mcp add");
	});

	test("--config points at this file, or at npx when the file is in a cache that gets cleaned", async () => {
		expect(JSON.parse((await run(["--config"])).out).mcpServers["color-xima"].args).toEqual([bin]);
		const cached = path.join(folder, "_npx/1a2b/node_modules/color-xima/color-xima-mcp.mjs");
		await Bun.write(cached, Bun.file(bin));
		const { stdout } = Bun.spawnSync(["node", cached, "--config"], { env: cleanEnv });
		expect(JSON.parse(stdout.toString()).mcpServers["color-xima"].args.slice(-3)).toEqual(["-y", "color-xima", "mcp"]);

		// On Windows both the settings and the printed command go through cmd.
		const windows = ["--import", 'data:text/javascript,Object.defineProperty(process,"platform",{value:"win32"})', cached];
		const onWindows = (...args: string[]) => Bun.spawnSync(["node", ...windows, ...args], { env: cleanEnv }).stdout.toString();
		expect(JSON.parse(onWindows("--config")).mcpServers["color-xima"]).toEqual({ command: "cmd", args: ["/c", "npx", "-y", "color-xima", "mcp"] });
		expect(onWindows("mcp", "--help")).toContain("claude mcp add -s user color-xima -- cmd /c npx -y color-xima mcp\n");
	});
});
