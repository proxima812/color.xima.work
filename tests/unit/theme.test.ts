import { describe, expect, test } from "bun:test";
import {
	contrastRatio,
	createTheme,
	formatTheme,
	hexToOklch,
	NEUTRALS,
	THEME_TEXT_PAIRS,
	THEME_TOKENS,
} from "@/lib/color";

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

	test("the brand color is primary, unchanged in light mode", () => {
		for (const brand of brands) expect(createTheme(brand).light.primary).toBe(brand);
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
	});

	test("shadcn/ui output colors the sidebar in both themes, plain CSS stays without it", () => {
		const theme = createTheme("#7c3aed");
		const code = formatTheme(theme, "tailwind");
		expect(code.match(/--sidebar: var\(--card\);/g)).toHaveLength(2);
		expect(code).toContain("--color-sidebar-ring: var(--sidebar-ring);");
		expect(formatTheme(theme, "css")).not.toContain("sidebar");
	});
});
