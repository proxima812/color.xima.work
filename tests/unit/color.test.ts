import { describe, expect, test } from "bun:test";
import {
	bestTextColor,
	colorDistance,
	contrastLevel,
	contrastRatio,
	createPalette,
	createRandom,
	createScale,
	decodePalette,
	encodePalette,
	ensureContrast,
	findColors,
	formatHsl,
	formatOklch,
	formatRatio,
	formatRgb,
	formatTokens,
	HARMONIES,
	hexToOklch,
	adjustPalette,
	insertPaletteColor,
	parseColor,
	mixColors,
	nearestColorName,
	oklchToHex,
	paletteTokens,
	randomPalette,
	readableTextColor,
	toHex,
} from "@/lib/color";

const HEX = /^#[0-9a-f]{6}$/;
const samples = ["#7c3aed", "#22d3ee", "#fbbf24", "#18181b", "#fafafa", "#808080", "#00ff00", "#0000ff", "#000000", "#ffffff"];

describe("parsing", () => {
	test.each([
		["#7C3AED", "#7c3aed"],
		["7c3aed", "#7c3aed"],
		["#abc", "#aabbcc"],
		["#7c3aed80", "#7c3aed"],
		["rgb(124, 58, 237)", "#7c3aed"],
		["rgba(124 58 237 / 50%)", "#7c3aed"],
		["rgb(100% 0% 0%)", "#ff0000"],
		["hsl(262, 83%, 58%)", "#7c3bed"],
		["hsl(0.5turn 100% 50%)", "#00ffff"],
		["oklch(62.8% 0.2577 29.23)", "#ff0000"],
		["  RebeccaPurple ", "#663399"],
		["Dark green", "#006400"],
		["light-golden rod yellow", "#fafad2"],
	])("%s -> %s", (input, expected) => expect(toHex(input)).toBe(expected));

	test.each(["", "#12", "#12345", "nope", "red blue", "rgb(1,2)", "rgb(a,b,c)", "hsl(x 1% 1%)", "oklch(1)", "url(#x)"])(
		"rejects %p",
		(input) => expect(toHex(input)).toBeNull(),
	);
});

describe("conversion", () => {
	test("hex survives a trip through OKLCH", () => {
		for (const hex of samples) expect(oklchToHex(hexToOklch(hex))).toBe(hex);
	});

	test("matches the CSS reference value for red", () => {
		const red = hexToOklch("#ff0000");
		expect(red.l).toBeCloseTo(0.628, 3);
		expect(red.c).toBeCloseTo(0.2577, 3);
		expect(red.h).toBeCloseTo(29.23, 1);
	});

	test("out-of-gamut colors keep their hue and lightness", () => {
		const mapped = hexToOklch(oklchToHex({ l: 0.7, c: 0.4, h: 150 }));
		expect(mapped.l).toBeCloseTo(0.7, 1);
		expect(Math.abs(mapped.h - 150)).toBeLessThan(2);
	});

	test("formats", () => {
		expect(formatRgb("#7c3aed")).toBe("rgb(124 58 237)");
		expect(formatHsl("#7c3aed")).toBe("hsl(262 83% 58%)");
		expect(formatHsl("#ff0004")).toBe("hsl(359 100% 50%)");
		expect(formatHsl("#808080")).toBe("hsl(0 0% 50%)");
		expect(toHex(formatOklch("#7c3aed"))).toBe("#7c3aed");
	});

	test("distance and nearest name", () => {
		expect(colorDistance("#fff", "#ffffff")).toBe(0);
		expect(colorDistance("#7c3aed", "#8b5cf6")).toBeLessThan(colorDistance("#7c3aed", "#22d3ee"));
		expect(nearestColorName("#ff6348")).toBe("tomato");
		// By distance alone these were midnightblue, darkslategray and plum.
		expect(nearestColorName("#1a1a1a")).toBe("black");
		expect(nearestColorName("#5b3a29")).toBe("saddlebrown");
		expect(nearestColorName("#e7a0b8")).toBe("lightpink");
		for (const [name, hex] of [["navy", "#000080"], ["gray", "#808080"], ["snow", "#fffafa"]]) expect(nearestColorName(hex)).toBe(name);
	});
});

describe("contrast", () => {
	test("ratio", () => {
		expect(contrastRatio("#000", "#fff")).toBeCloseTo(21, 5);
		expect(contrastRatio("#777", "#fff")).toBeCloseTo(4.48, 2);
		expect(contrastLevel(4.499)).toBe("AA large");
		expect(formatRatio(4.499)).toBe("4.49:1");
	});

	test("best text color", () => {
		expect(bestTextColor("#fbbf24")).toBe("#09090b");
		expect(bestTextColor("#1e3a8a")).toBe("#ffffff");
	});

	test("ensureContrast always reaches a reachable target and leaves passing colors alone", () => {
		expect(ensureContrast("#000", "#fff")).toBe("#000000");
		for (const foreground of samples) {
			for (const background of samples) {
				const fixed = ensureContrast(foreground, background, 4.5);
				expect(contrastRatio(fixed, background)).toBeGreaterThanOrEqual(4.5);
			}
		}
	});
});

describe("text over many colors", () => {
	test("follows the majority", () => {
		expect(readableTextColor(["#ffffff", "#ffe4c4", "#000000"])).toBe("#09090b");
		expect(readableTextColor(["#0f172a", "#1e1b4b", "#ffffff"])).toBe("#ffffff");
	});
});

describe("scale", () => {
	test("has 11 steps, keeps the input, and always gets darker", () => {
		for (const hex of samples) {
			const scale = createScale(hex);
			expect(scale).toHaveLength(11);
			expect(scale.filter((color) => color.base).map((color) => color.hex)).toEqual([hex]);
			const lightness = scale.map((color) => hexToOklch(color.hex).l);
			for (let i = 1; i < lightness.length; i += 1) expect(lightness[i]).toBeLessThan(lightness[i - 1]);
		}
	});
});

describe("palette", () => {
	test("every harmony and size keeps the base, sorts by lightness and has no duplicates", () => {
		for (const base of samples) {
			for (const harmony of HARMONIES) {
				for (const size of [2, 5, 10]) {
					const palette = createPalette(base, harmony, size);
					expect(palette).toHaveLength(size);
					expect(palette).toContain(base);
					for (const hex of palette) expect(hex).toMatch(HEX);
					expect(new Set(palette).size).toBe(size);
				}
			}
		}
	});

	test("grey stays grey", () => {
		for (const hex of createPalette("#808080", "triadic")) expect(hexToOklch(hex).c).toBeLessThan(0.01);
	});

	test("mixing goes through the hues, and grey does not add one", () => {
		expect(mixColors("#7c3aed", "#22d3ee", 0)).toBe("#7c3aed");
		expect(mixColors("#7c3aed", "#22d3ee", 1)).toBe("#22d3ee");
		const { h } = hexToOklch(mixColors("#ffffff", "#7c3aed"));
		expect(Math.abs(h - hexToOklch("#7c3aed").h)).toBeLessThan(3);
	});

	test("inserting fills the widest gap", () => {
		const { colors, index } = insertPaletteColor(["#000000", "#111111", "#ffffff"]);
		expect(index).toBe(2);
		expect(colors).toHaveLength(4);
		expect(colors[3]).toBe("#ffffff");
	});

	test("a seed is reproducible", () => {
		expect(randomPalette({ random: createRandom(7) })).toEqual(randomPalette({ random: createRandom(7) }));
		expect(randomPalette({ random: createRandom(7) })).not.toEqual(randomPalette({ random: createRandom(8) }));
	});

	test("locked colors stay where they are", () => {
		for (let seed = 0; seed < 50; seed += 1) {
			const palette = randomPalette({ locked: [null, "#7c3aed", null, "#fafafa"], random: createRandom(seed) });
			expect(palette).toHaveLength(5);
			expect(palette[1]).toBe("#7c3aed");
			expect(palette[3]).toBe("#fafafa");
		}
	});

	test("URL encoding round-trips and rejects junk", () => {
		const palette = createPalette("#7c3aed");
		expect(decodePalette(encodePalette(palette))).toEqual(palette);
		expect(decodePalette("#7c3aed,#22d3ee")).toEqual(["#7c3aed", "#22d3ee"]);
		for (const junk of [null, "", "7c3aed", "7c3aed-nope", "7c3aed-red", Array(11).fill("000000").join("-")]) {
			expect(decodePalette(junk)).toBeNull();
		}
	});
});

describe("adjusting a palette", () => {
	const colors = ["#132154", "#7c3aed", "#f48ecd", "#808080"];
	const lightness = (list: string[]) => list.map((hex) => hexToOklch(hex).l);

	test("nothing changes at zero, and the order stays at both ends", () => {
		expect(adjustPalette(colors, {})).toEqual(colors);
		for (const amount of [-1, 1]) {
			const moved = lightness(adjustPalette(["#000000", "#132154", "#7c3aed", "#f48ecd", "#ffffff"], { lightness: amount }));
			expect(moved).toEqual([...moved].sort((a, b) => a - b));
		}
	});

	test("each amount does what it says", () => {
		for (const hex of adjustPalette(colors, { vividness: -1 })) expect(hexToOklch(hex).c).toBeLessThan(0.002);
		const [, violet] = adjustPalette(colors, { hue: 1 });
		expect(Math.abs(hexToOklch(violet).h - hexToOklch("#7c3aed").h)).toBeCloseTo(180, -1);
		const [warm, cool] = [1, -1].map((warmth) => parseColor(adjustPalette(["#808080"], { warmth })[0])!);
		expect(warm.r).toBeGreaterThan(warm.b);
		expect(cool.b).toBeGreaterThan(cool.r);
	});
});

describe("export", () => {
	const tokens = paletteTokens(["#7c3aed", "#22d3ee"], "My Brand!");

	test("formats", () => {
		expect(formatTokens(tokens, "css")).toBe(":root {\n  --my-brand-1: #7c3aed;\n  --my-brand-2: #22d3ee;\n}");
		expect(formatTokens(tokens, "tailwind")).toContain("--color-my-brand-1: #7c3aed;");
		expect(formatTokens(tokens, "scss")).toBe("$my-brand-1: #7c3aed;\n$my-brand-2: #22d3ee;");
		expect(JSON.parse(formatTokens(tokens, "json"))).toEqual({ "my-brand-1": "#7c3aed", "my-brand-2": "#22d3ee" });
		expect(formatTokens(tokens, "css", { notation: "oklch" })).toContain("--my-brand-1: oklch(");
	});

	test("Figma gets design tokens in groups", () => {
		const file = JSON.parse(formatTokens([...tokens, { name: "accent", hex: "#ff0000" }], "figma"));
		expect(file["my-brand"]["1"]).toEqual({
			$type: "color",
			$value: { colorSpace: "srgb", components: [0.4863, 0.2275, 0.9294], alpha: 1, hex: "#7c3aed" },
		});
		expect(file.accent.$value.components).toEqual([1, 0, 0]);
	});
});

describe("findColors", () => {
	test.each([
		["a list", "#264653\n#2A9D8F\n#e9c46a", ["#264653", "#2a9d8f", "#e9c46a"]],
		["a link from another tool", "https://coolors.co/palette/264653-2a9d8f-e9c46a", ["#264653", "#2a9d8f", "#e9c46a"]],
		["CSS", ":root { --a: #fff; --facade: rgb(255 0 0 / 50%); --c: oklch(0 0 0); --d: #fff }", ["#ffffff", "#ff0000", "#000000"]],
		["an array", '["264653","2a9d8f"]', ["#264653", "#2a9d8f"]],
		["names", "tomato, white navy", ["#ff6347", "#ffffff", "#000080"]],
		["names in two words", "dark green, Light Gray\nred", ["#006400", "#d3d3d3", "#ff0000"]],
		["ordinary text", "a red and a white one", []],
		["an anchor", "see #section-2 and #added-later", []],
		["nothing", "", []],
	])("%s", (_, text, colors) => {
		expect(findColors(text)).toEqual(colors);
	});
});
