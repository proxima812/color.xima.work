import { describe, expect, test } from "bun:test";
import {
	blend,
	contrastRatio,
	createPalette,
	createRandom,
	createTheme,
	formatTheme,
	HARMONIES,
	hexToOklch,
	linkButtonAdvice,
	NEUTRALS,
	pickBrand,
	randomPalette,
	THEME_TEXT_PAIRS,
	THEME_TOKENS,
} from "@/lib/color";
import { readyPalettes } from "@/data/palettes";

const brands = ["#7c3aed", "#facc15", "#22d3ee", "#000000", "#ffffff", "#808080", "#1e1b4b", "#fef9c3", "#ff0000", "#00ff00", "#0f766e", "#777777"];

describe("theme", () => {
	test("all text is readable in both modes for any brand color", () => {
		const failures: string[] = [];
		for (const brand of brands) {
			for (const neutral of NEUTRALS) {
				for (const [mode, colors] of Object.entries(createTheme(brand, neutral))) {
					for (const [foreground, background] of THEME_TEXT_PAIRS) {
						const ratio = contrastRatio(colors[foreground], colors[background]);
						if (ratio < 4.5) failures.push(`${brand} ${neutral} ${mode} ${foreground}/${background} ${ratio.toFixed(2)}`);
					}
					for (const background of ["background", "card"] as const) {
						const ratio = contrastRatio(colors.ring, colors[background]);
						if (ratio < 3) failures.push(`${brand} ${neutral} ${mode} ring/${background} ${ratio.toFixed(2)}`);
					}
				}
			}
		}
		expect(failures).toEqual([]);
	});

	test("red text on a tint of itself is readable, the way shadcn/ui draws destructive buttons", () => {
		for (const brand of brands) {
			for (const [mode, theme] of Object.entries(createTheme(brand))) {
				for (const surface of [theme.background, theme.card]) {
					const tint = blend(theme.destructive, surface, mode === "light" ? 0.1 : 0.2);
					expect(contrastRatio(theme.destructive, tint), `${brand} ${mode}`).toBeGreaterThanOrEqual(4.5);
				}
			}
		}
	});

	test("a palette gives the page, the text and the accents, and stays readable", () => {
		const failures: string[] = [];
		const random = Array.from({ length: 3000 }, (_, seed) => randomPalette({ size: 2 + (seed % 9), random: createRandom(seed) }));
		for (const colors of [...readyPalettes.map((palette) => [...palette.colors]), ...random, ["#ff0000", "#00ff00"], ["#777777", "#808080"]]) {
			const brand = pickBrand(colors);
			for (const neutral of NEUTRALS) {
				for (const [mode, theme] of Object.entries(createTheme(brand, neutral, colors))) {
					for (const [foreground, background] of THEME_TEXT_PAIRS) {
						const ratio = contrastRatio(theme[foreground], theme[background]);
						if (ratio < 4.5) failures.push(`${colors} ${neutral} ${mode} ${foreground}/${background} ${ratio.toFixed(2)}`);
					}
				}
			}
		}
		expect(failures).toEqual([]);

		const bakery = readyPalettes.find(({ name }) => name === "bakery-morning")!.colors;
		const { light, dark } = createTheme(pickBrand(bakery), "tinted", bakery);
		expect([light.background, light.foreground, light.primary, light["chart-2"]]).toEqual(["#fff8ec", "#3b2314", "#a4501f", "#e8a24c"]);
		expect(hexToOklch(dark.background).l).toBeLessThan(0.21);

		// The bright green leads, not the near-black next to it.
		const terminal = readyPalettes.find(({ name }) => name === "terminal")!.colors;
		expect(pickBrand(terminal)).toBe("#22c55e");
	});

	test("a page made from a generated palette is calm, and cards still stand out on it", () => {
		const chroma = (hex: string) => hexToOklch(hex).c;
		for (const brand of ["#0f766e", "#ff5a1f", "#2563eb", "#7c3aed", "#facc15", "#fef08a"]) {
			for (const harmony of HARMONIES) {
				const { light, dark } = createTheme(brand, "tinted", createPalette(brand, harmony));
				expect(chroma(light.background), `${brand} ${harmony}`).toBeLessThan(0.012);
				expect(hexToOklch(light.background).l, `${brand} ${harmony}`).toBeGreaterThan(0.975);
				expect(chroma(dark.background), `${brand} ${harmony}`).toBeLessThan(0.026);
				for (const { background, card, border } of [light, dark]) {
					expect(hexToOklch(card).l).toBeGreaterThan(hexToOklch(background).l + 0.008);
					expect(contrastRatio(border, background)).toBeGreaterThan(1.15);
				}
			}
		}
	});

	test("ready palettes keep their own paper color as the page", () => {
		const moved = readyPalettes.filter(({ colors }) => createTheme(pickBrand(colors), "tinted", colors).light.background !== colors.at(-1));
		expect(moved.map(({ name }) => name)).toEqual(["midnight-studio", "campfire", "old-postcard", "canyon", "chili-chocolate"]);
	});

	test("the brand color is primary, unchanged in light mode wherever it can be seen", () => {
		for (const brand of brands) {
			const { light } = createTheme(brand);
			if (light.primary !== brand) expect(contrastRatio(brand, light.background), brand).toBeLessThan(1.2);
		}
		expect(brands.filter((brand) => createTheme(brand).light.primary !== brand)).toEqual(["#ffffff", "#fef9c3"]);
	});

	test("a brand color that would disappear on the page is changed there, and only there", () => {
		const white = createTheme("#ffffff");
		expect(white.light.primary).toBe(white.light.foreground);
		expect(white.dark.primary).toBe("#ffffff");
		const black = createTheme("#000000");
		expect(black.light.primary).toBe("#000000");
		expect(black.dark.primary).toBe(black.dark.foreground);
		for (const pale of ["#fef9c3", "#f0f9ff", "#fdf2f8"]) {
			const { light } = createTheme(pale);
			expect(contrastRatio(light.primary, light.background), pale).toBeGreaterThanOrEqual(3);
			expect(contrastRatio(light["primary-foreground"], light.primary), pale).toBeGreaterThanOrEqual(4.5);
		}
		// Yellow is light too, but people can see it.
		expect(createTheme("#facc15").light.primary).toBe("#facc15");
	});

	test("the link button of shadcn/ui gets advice only where primary is too weak for text", () => {
		expect(linkButtonAdvice(createTheme("#0f766e"))).toMatch(/as low as 3\.\d\d:1 in the dark theme\. .* text-link, which has at least [4-9]\.\d\d:1\.$/);
		expect(linkButtonAdvice(createTheme("#ff5a1f"))).toContain("as low as 3.02:1 in the light theme.");
		expect(linkButtonAdvice(createTheme("#ffffff"))).toBe("");
	});

	test("gray neutrals have no tint", () => {
		const { light, dark } = createTheme("#7c3aed", "gray");
		for (const color of [light.background, light.border, dark.background, dark.muted]) {
			expect(hexToOklch(color).c).toBeLessThan(0.001);
		}
	});

	test("formats define every token in both modes", () => {
		const theme = createTheme("#7c3aed");
		for (const darkMode of ["class", "media"] as const) {
			const css = formatTheme(theme, "css", { darkMode });
			for (const token of THEME_TOKENS) expect(css.split(`--${token}: `)).toHaveLength(3);
			expect(css.split("{").length).toBe(css.split("}").length);
		}
		const tailwind = formatTheme(theme, "tailwind", { notation: "oklch" });
		expect(tailwind).toContain("--color-primary: var(--primary);");
		expect(tailwind).toContain("--primary: oklch(");
		expect(JSON.parse(formatTheme(theme, "json"))).toEqual(theme);
		expect(tailwind).toContain("--radius: 0.75rem;");
		expect(formatTheme(theme, "css", { radius: 0 })).toContain("--radius: 0rem;");
	});

	test("shadcn/ui output colors the sidebar in both themes, plain CSS stays without it", () => {
		const theme = createTheme("#7c3aed");
		const code = formatTheme(theme, "tailwind");
		expect(code.match(/--sidebar: var\(--card\);/g)).toHaveLength(2);
		expect(code).toContain("--color-sidebar-ring: var(--sidebar-ring);");
		expect(formatTheme(theme, "css")).not.toContain("sidebar");
	});
});
