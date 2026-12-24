import { paletteMoods, paletteTitle, searchPalettes } from "@/data/palettes";
import { tagOrder } from "@/data/tags";
import {
	alphaOf,
	bestTextColor,
	createPalette,
	createRandom,
	createScale,
	DEFAULT_PALETTE_SIZE,
	DEFAULT_RADIUS,
	encodePalette,
	formatRatio,
	formatTheme,
	formatTokens,
	HARMONIES,
	linkButtonAdvice,
	MAX_PALETTE_SIZE,
	MIN_PALETTE_SIZE,
	nearestColorName,
	NEUTRALS,
	paletteTokens,
	pickBrand,
	randomPalette,
	shadcnItem,
	slugifyTokenName,
	THEME_FORMATS,
	toHex,
	TOKEN_FORMATS,
	type ThemeColors,
	type ThemeToken,
} from "@/lib/color";
import {
	brandThemeLink,
	changedPrimary,
	checkContrast,
	contrastLink,
	GRADIENT_FORMATS,
	gradientCode,
	mergingColors,
	newSeed,
	paletteLink,
	scaleLink,
	searchGradients,
	themeFrom,
	themeLink,
	toHexStrict,
} from "./answers";
import { getGradient } from "./catalog";
import { createPainter, type Painter } from "./terminal";

/** Exit codes, the way grep has them: 1 is "no" (nothing found, contrast too low), 2 is a mistake in the command. */
const OK = 0;
const NO = 1;
const MISTAKE = 2;

const NOTATIONS = ["hex", "oklch"] as const;
const TONES = ["light", "dark"] as const;
const DARK_MODES = ["class", "media"] as const;

/** Unquoted, most shells read `#a4501f` as the start of a comment, and the program never sees it. */
const QUOTES = 'Put #colors in quotes, or leave the # out: "#a4501f" or a4501f.';

class Options {
	constructor(
		readonly json: boolean,
		private readonly values: ReadonlyMap<string, string[]>,
	) {}

	all(name: string): string[] {
		return this.values.get(name) ?? [];
	}

	text(name: string): string | undefined {
		return this.all(name).at(-1);
	}

	choice<T extends string>(name: string, allowed: readonly T[]): T | undefined {
		const value = this.text(name);
		if (value === undefined) return undefined;
		const found = allowed.find((entry) => entry === value.toLowerCase());
		if (!found) throw new Error(`--${name} cannot be "${value}". Use one of: ${allowed.join(", ")}.`);
		return found;
	}

	number(name: string, min: number, max: number, whole = true): number | undefined {
		const value = this.text(name);
		if (value === undefined) return undefined;
		const number = value.trim() === "" ? Number.NaN : Number(value);
		if (!(number >= min && number <= max) || (whole && !Number.isInteger(number))) {
			throw new Error(`--${name} must be a ${whole ? "whole " : ""}number from ${min} to ${max}, not "${value}".`);
		}
		return number;
	}
}

interface Context {
	words: string[];
	options: Options;
	/** The answer itself, on stdout. */
	print(...lines: string[]): void;
	/** Previews and advice around code, on stderr, so `theme red > theme.css` saves only the CSS. */
	note(...lines: string[]): void;
	/** Colors for `print` and for `note`: one can be a file while the other is a terminal. */
	paint: Painter;
	paintNote: Painter;
	/** How the person started this program, for examples they can copy. */
	program: string;
}

interface Command {
	usage: string;
	summary: string;
	/** Name, then value (nothing for the shared --json), then what it does. */
	options: readonly (readonly [name: string, value: string, help: string])[];
	examples: readonly string[];
	json?: boolean;
	run(context: Context): number;
}

const list = (values: readonly string[]) => values.join(", ");
const notationOption = ["notation", "<kind>", "How colors are written: hex (default), oklch"] as const;

/** One row per color, readable with and without a colored terminal. */
function colorRows(colors: readonly string[], paint: Painter): string[] {
	return colors.map((hex) => {
		const text = bestTextColor(hex);
		return `${paint.enabled ? `${paint.chip("   Aa   ", hex, text)}  ` : ""}${hex}  ${paint.dim(`near ${nearestColorName(hex)}, text on it: ${text}`)}`;
	});
}

function oneColor(words: readonly string[], usage: string): string {
	if (words.length === 0) throw new Error(`Which color? Usage: ${usage}\n${QUOTES}`);
	return words.join(" ");
}

function json(value: unknown): string {
	return JSON.stringify(value, null, 2);
}

const PREVIEW: readonly (readonly [background: ThemeToken, text: ThemeToken])[] = [
	["background", "foreground"],
	["card", "card-foreground"],
	["primary", "primary-foreground"],
	["secondary", "secondary-foreground"],
	["accent", "accent-foreground"],
	["muted", "muted-foreground"],
];
const CHARTS = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"] as const;

function themeRow(mode: string, colors: ThemeColors, paint: Painter): string {
	const chips = PREVIEW.map(([background, text]) => paint.chip(` ${background} `, colors[background], colors[text]));
	return `${mode.padEnd(5)} ${chips.join("")}${CHARTS.map((chart) => paint.chip("   ", colors[chart])).join("")}`;
}

const commands: Record<string, Command> = {
	palette: {
		usage: "palette [color]",
		summary: "Make a palette around a color, or a random one",
		options: [
			["harmony", "<kind>", list(HARMONIES)],
			["size", "<n>", `How many colors, ${MIN_PALETTE_SIZE}-${MAX_PALETTE_SIZE} (default ${DEFAULT_PALETTE_SIZE})`],
			["seed", "<n>", "Repeat a random palette"],
			["format", "<kind>", `Print code: ${list(TOKEN_FORMATS)}`],
			["name", "<name>", "Variable name in the code (default palette)"],
			notationOption,
		],
		examples: ['palette "#a4501f"', "palette", "palette teal --harmony triadic --format css"],
		json: true,
		run({ words, options, print, note, paint, paintNote, program }) {
			const base = words.join(" ");
			if (base && !toHex(base)) {
				// Anything else, such as "#zzz", a shell would drop or read in its own way.
				const query = /^[\w -]+$/.test(base) ? ` ${base}` : "";
				throw new Error(`"${base}" is not a color. To find a palette by words, run: ${program} palettes${query}`);
			}
			const harmony = options.choice("harmony", HARMONIES);
			const size = options.number("size", MIN_PALETTE_SIZE, MAX_PALETTE_SIZE);
			const format = options.choice("format", TOKEN_FORMATS);
			const notation = options.choice("notation", NOTATIONS);
			const seed = options.number("seed", 0, Number.MAX_SAFE_INTEGER) ?? newSeed();
			const colors = base ? createPalette(base, harmony, size) : randomPalette({ size, harmony, random: createRandom(seed) });
			const merging = mergingColors(colors);
			if (options.json) {
				print(json({ colors, ...(base ? {} : { seed }), url: paletteLink(colors, base), ...(base ? { themeUrl: brandThemeLink(base, colors) } : {}) }));
				return OK;
			}
			const about = [
				...(merging.length ? [`Hard to tell apart with color blindness, so add a label or icon: ${list(merging)}.`] : []),
				...(base ? [] : [`Random palette. Add --seed ${seed} to get it again. For your own color: ${program} palette "#a4501f"`]),
				`Edit in the browser: ${paletteLink(colors, base)}`,
				...(base
					? [
							`See it as a theme: ${brandThemeLink(base, colors)}`,
							`Get that theme: ${program} theme ${encodePalette(colors).replaceAll("-", " ")} --brand ${toHexStrict(base).slice(1)}`,
						]
					: []),
			];
			if (format) {
				note(...colorRows(colors, paintNote), "", ...about, "");
				print(formatTokens(paletteTokens(colors, options.text("name")), format, { notation }));
			} else {
				print(...colorRows(colors, paint), "", ...about);
			}
			return OK;
		},
	},

	palettes: {
		usage: "palettes <words>",
		summary: "Find a curated palette by business, mood or color",
		options: [
			["mood", "<mood>", list(paletteMoods)],
			["color", "<color>", "A color it should contain. Can be repeated"],
			["limit", "<n>", "How many to show, 1-50 (default 5)"],
		],
		examples: ["palettes bakery", "palettes dark luxury --limit 3", 'palettes --color "#0f766e"'],
		json: true,
		run({ words, options, print, note, paint, program }) {
			const found = searchPalettes({
				query: words.join(" "),
				mood: options.choice("mood", paletteMoods),
				colors: options.all("color"),
			}).slice(0, options.number("limit", 1, 50) ?? 5);
			if (options.json) {
				print(json(found.map(({ name, tag, picks, colors }) => ({ name, mood: tag, goodFor: picks, colors, url: paletteLink(colors) }))));
			} else {
				for (const [index, { name, tag, picks, colors }] of found.entries()) {
					if (index) print("");
					print(`${paint.bold(paletteTitle(name))} ${paint.dim(`(${tag}) good for: ${list(picks)}`)}`);
					if (paint.enabled) print(paint.blocks(colors));
					print(colors.join(" "), paint.dim(paletteLink(colors)));
				}
			}
			if (found.length) return OK;
			note(`No ready palette matches. Search words are in English. Try another word or --mood, or make one: ${program} palette`);
			return NO;
		},
	},

	gradients: {
		usage: "gradients <words>",
		summary: "Find a CSS gradient by mood, material, color or use",
		options: [
			["tag", "<family>", list(tagOrder)],
			["tone", "<tone>", list(TONES)],
			["color", "<color>", "A color it should contain. Can be repeated"],
			["limit", "<n>", "How many to show, 1-50 (default 8)"],
		],
		examples: ["gradients purple aurora", "gradients dark hero --limit 3", "gradients --tag mesh --color teal"],
		json: true,
		run({ words, options, print, note, paint, program }) {
			const query = words.join(" ");
			const tag = options.choice("tag", tagOrder);
			const { found, wholeFamily } = searchGradients({
				query,
				tag,
				tone: options.choice("tone", TONES),
				colors: options.all("color"),
				limit: options.number("limit", 1, 50) ?? 8,
			});
			if (wholeFamily && found.length) note(`No ${tag} gradient matches "${query}". These are others of that family.`, "");
			if (options.json) {
				print(json(found.map(({ name, tag, colors, picks, textOn, url }) => ({ name, tag, colors, goodFor: picks, textOn, url }))));
			} else {
				for (const { name, tag, colors, picks, url } of found) {
					const strip = paint.strip(colors);
					print(`${strip && `${strip}  `}${paint.bold(name)} ${paint.dim(`(${tag})${picks.length ? ` good for: ${list(picks)}` : ""}`)}`);
					print(`${strip && " ".repeat(26)}${paint.dim(url)}`);
				}
			}
			if (found.length) {
				if (!options.json) note("", `Get the code: ${program} gradient ${found[0].name}`);
				return OK;
			}
			note("Nothing matches. Search words are in English. Try a color or another word, or drop --tag and --tone.");
			return NO;
		},
	},

	gradient: {
		usage: "gradient <name>",
		summary: "Print the code of one gradient",
		options: [["format", "<kind>", `${list(GRADIENT_FORMATS)} (default css)`]],
		examples: ["gradient glow-siri-halo", "gradient glow-siri-halo --format tailwind"],
		json: true,
		run({ words, options, print, note, paintNote, program }) {
			const search = `${program} gradients purple aurora`;
			if (words.length === 0) throw new Error(`Which gradient? Find names with: ${search}`);
			const format = options.choice("format", GRADIENT_FORMATS) ?? "css";
			const item = getGradient(words.join(" "), `Find names with: ${search}`);
			const code = gradientCode(item, format);
			const { name, tag, colors, textOn, url } = item;
			if (options.json) {
				print(json({ name, tag, colors, textOn, url, format, code }));
				return OK;
			}
			const strip = paintNote.strip(colors, 48);
			note(...(strip ? [strip] : []), `${paintNote.bold(name)} ${paintNote.dim(`(${tag}) ${colors.join(" ")}`)}`);
			if (textOn) note(`Text on it: ${textOn}`);
			note(`See it: ${url}`, "");
			print(code);
			return OK;
		},
	},

	theme: {
		usage: "theme <color...>",
		summary: "Make a light and dark theme from a color or a palette",
		options: [
			["format", "<kind>", `${list([...THEME_FORMATS, "shadcn"])} (default css)`],
			["brand", "<color>", "With a palette: the color for buttons"],
			["neutral", "<kind>", "Greys: tinted with the color (default), gray"],
			["radius", "<rem>", `Corner radius, 0-2 (default ${DEFAULT_RADIUS})`],
			["dark-mode", "<kind>", "class for .dark on <html> (default), media to follow the system"],
			notationOption,
		],
		examples: [
			'theme "#0f766e" > theme.css',
			"theme 3b2314 a4501f e8a24c f6d9a8 fff8ec --format tailwind",
			"theme teal --format shadcn > theme.json",
		],
		json: true,
		run({ words, options, print, note, paintNote, program }) {
			const colors = words.map(toHexStrict);
			const given = options.text("brand");
			if (colors.length === 0 && !given) {
				throw new Error(`Which color? Usage: ${program} theme <color...>\n${QUOTES}`);
			}
			if (colors.length > MAX_PALETTE_SIZE) throw new Error(`A palette has at most ${MAX_PALETTE_SIZE} colors, and these are ${colors.length}.`);
			// One color is the brand; two and more are a palette, as in the generator on the site.
			const palette = colors.length > 1 ? colors : undefined;
			const brand = given ?? (palette ? undefined : colors[0]);
			const neutral = options.choice("neutral", NEUTRALS) ?? "tinted";
			const radius = options.number("radius", 0, 2, false) ?? DEFAULT_RADIUS;
			const format = options.choice("format", [...THEME_FORMATS, "shadcn"]) ?? "css";
			const notation = options.choice("notation", NOTATIONS);
			const darkMode = options.choice("dark-mode", DARK_MODES);
			const theme = themeFrom(brand, palette, neutral);
			if (options.json) {
				print(formatTheme(theme, "json"));
				return OK;
			}
			const main = toHexStrict(brand ?? pickBrand(colors));
			if (paintNote.enabled) note(themeRow("light", theme.light, paintNote), themeRow("dark", theme.dark, paintNote), "");
			note(
				...(brand ? [] : [`Buttons use ${main}, picked from the palette. For your own color add --brand.`]),
				...changedPrimary(theme, main),
				...(format === "shadcn" ? ["Save this as theme.json in your project, then run: npx shadcn@latest add ./theme.json", "The project needs shadcn/ui first: npx shadcn@latest init"] : []),
				"For text links use --link, not --primary: it is adjusted until it reads on the page.",
				...(format === "shadcn" || format === "tailwind" ? [linkButtonAdvice(theme)].filter(Boolean) : []),
				`See it on a sample interface: ${themeLink(main, palette, neutral, radius)}`,
				"",
			);
			print(format === "shadcn" ? json(shadcnItem(theme, { notation, radius })) : formatTheme(theme, format, { notation, darkMode, radius }));
			return OK;
		},
	},

	scale: {
		usage: "scale <color>",
		summary: "Make a 50-950 scale around a color",
		options: [
			["format", "<kind>", `${list(TOKEN_FORMATS)} (default tailwind)`],
			["name", "<name>", "Variable name in the code (default brand)"],
			notationOption,
		],
		examples: ['scale "#7c3aed"', "scale teal --name ocean --format scss"],
		json: true,
		run({ words, options, print, note, paintNote, program }) {
			const color = oneColor(words, `${program} scale <color>`);
			const scale = createScale(color);
			const format = options.choice("format", TOKEN_FORMATS) ?? "tailwind";
			const notation = options.choice("notation", NOTATIONS);
			const prefix = slugifyTokenName(options.text("name") ?? "brand");
			const url = scaleLink(color, prefix);
			if (options.json) {
				print(json({ name: prefix, steps: scale, url }));
				return OK;
			}
			if (paintNote.enabled) note(scale.map(({ step, hex }) => paintNote.chip(` ${step} `.padEnd(6), hex)).join(""), "");
			note(`Your color is ${prefix}-${scale.find((entry) => entry.base)?.step}.`, `See it in light and dark: ${url}`, "");
			print(formatTokens(scale.map(({ step, hex }) => ({ name: `${prefix}-${step}`, hex })), format, { notation }));
			return OK;
		},
	},

	contrast: {
		usage: "contrast <text> <background>",
		summary: "Check whether text is readable (WCAG)",
		options: [["target", "<ratio>", "4.5 for body text (default), 3 for large text and icons, 7 for AAA"]],
		examples: ['contrast "#777" white', "contrast white 0f766e --target 7"],
		json: true,
		run({ words, options, print, paint, program }) {
			if (words.length !== 2) {
				throw new Error(
					`Give two colors: the text, then the background. Usage: ${program} contrast <text> <background>\n${QUOTES} A color of several words needs quotes too.`,
				);
			}
			const [written, behind] = words;
			const target = options.number("target", 1, 21, false) ?? 4.5;
			const check = checkContrast(written, behind, target);
			const { foreground, background, ratio, level, passes, suggestion } = check;
			if (options.json) {
				print(json({ ...check, url: contrastLink(check) }));
				return passes ? OK : NO;
			}
			if (alphaOf(written) < 1) print(`${written} looks like ${foreground} here.`);
			const sample = (color: string) => (paint.enabled ? `${paint.chip("  Sample text  ", background, color)}  ` : "");
			print(`${sample(foreground)}${foreground} on ${background}: ${formatRatio(ratio)}, WCAG ${level}. ${passes ? "Passes" : "Below"} ${target}:1.`);
			if (suggestion) {
				const { color } = suggestion;
				const reached = formatRatio(suggestion.ratio);
				print(
					suggestion.passes
						? `${sample(color)}Closest text color that passes: ${color} (${reached}).`
						: `${sample(color)}No text color reaches ${target}:1 on this background. The best is ${color} (${reached}); change the background instead.`,
				);
			}
			print(`See it with sample text: ${contrastLink(check)}`);
			return passes ? OK : NO;
		},
	},
};

/** Splits what follows the command into words and options. Returns `null` when the person asked for help. */
function parseArguments(args: readonly string[], name: string, command: Command, program: string): { words: string[]; options: Options } | null {
	const words: string[] = [];
	const values = new Map<string, string[]>();
	let asJson = false;
	for (let index = 0; index < args.length; index += 1) {
		const arg = args[index];
		if (arg === "--") {
			words.push(...args.slice(index + 1));
			break;
		}
		if (!arg.startsWith("-")) {
			// `palette "$COLOR"` with an empty variable is the same as no color.
			if (arg.trim()) words.push(arg);
			continue;
		}
		if (arg === "--help" || arg === "-h") return null;
		if (arg === "--json" && command.json) {
			asJson = true;
			continue;
		}
		const [, option, inline] = arg.match(/^--([^=]+)(?:=([\s\S]*))?$/) ?? [];
		if (!command.options.some(([known]) => known === option)) {
			const known = [...command.options.map(([known]) => `--${known}`), ...(command.json ? ["--json"] : [])];
			throw new Error(`${name} has no option ${arg.split("=")[0]}. It has ${list(known)}. More: ${program} ${name} --help`);
		}
		const value = inline ?? args[index + 1];
		if (value === undefined || (inline === undefined && value.startsWith("--"))) {
			throw new Error(`--${option} needs a value. More: ${program} ${name} --help${option === "color" || option === "brand" ? `\n${QUOTES}` : ""}`);
		}
		if (inline === undefined) index += 1;
		values.set(option, [...(values.get(option) ?? []), value]);
	}
	return { words, options: new Options(asJson, values) };
}

function columns(rows: readonly (readonly [string, string])[]): string {
	const width = Math.max(...rows.map(([left]) => left.length));
	return rows.map(([left, right]) => `  ${left.padEnd(width)}  ${right}`).join("\n");
}

function commandHelp({ usage, summary, options, examples, json }: Command, program: string): string {
	const rows = [
		...options.map(([name, value, help]) => [`--${name} ${value}`, help] as const),
		...(json ? [["--json", "Print data for scripts"] as const] : []),
	];
	return `${summary}.

Usage: ${program} ${usage} [options]

Options:
${columns(rows)}

Examples:
${examples.map((example) => `  ${program} ${example}`).join("\n")}`;
}

export function generalHelp(program: string, version: string, connect: string): string {
	return `color.xima ${version}: palettes, gradients and themes in your terminal

Usage: ${program} <command>

${columns([
	...Object.values(commands).map(({ usage, summary }) => [usage, summary] as const),
	["mcp", "Start the MCP server for an AI app"],
])}

Try:
  ${program} palette "#a4501f"
  ${program} palettes bakery
  ${program} gradients purple aurora

Colors: hex, rgb(), hsl(), oklch() or a CSS name. ${QUOTES}
Options of a command: ${program} palette --help
Exit code: 0 is fine, 1 is nothing found or contrast too low, 2 is a mistake in the command.

${connect}`;
}

/** Runs one command and returns the exit code. */
export function runCommand(name: string, args: readonly string[], program: string): number {
	const print = (...lines: string[]) => void process.stdout.write(lines.map((line) => `${line}\n`).join(""));
	const note = (...lines: string[]) => void process.stderr.write(lines.map((line) => `${line}\n`).join(""));
	try {
		const command = Object.hasOwn(commands, name) ? commands[name] : undefined;
		if (!command) {
			throw new Error(
				toHex(name)
					? `"${name}" is a color. For a palette around it, run: ${program} palette "${name}"`
					: `There is no command "${name}". Commands: ${list([...Object.keys(commands), "mcp"])}. More: ${program} --help`,
			);
		}
		const parsed = parseArguments(args, name, command, program);
		if (!parsed) {
			print(commandHelp(command, program));
			return OK;
		}
		return command.run({ ...parsed, print, note, paint: createPainter(process.stdout), paintNote: createPainter(process.stderr), program });
	} catch (error) {
		note(error instanceof Error ? error.message : String(error));
		return MISTAKE;
	}
}
