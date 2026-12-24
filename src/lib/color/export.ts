import { formatOklch, requireColor, rgbToHex } from "./convert";

export const TOKEN_FORMATS = ["css", "tailwind", "scss", "json", "figma"] as const;
export type TokenFormat = (typeof TOKEN_FORMATS)[number];

export interface ColorToken {
	/** Kebab-case, without any prefix: `brand-500`. */
	name: string;
	hex: string;
}

export interface FormatTokensOptions {
	/** How values are written. JSON and Figma have their own way. */
	notation?: "hex" | "oklch";
}

export function slugifyTokenName(name: string, fallback = "brand"): string {
	return (
		name
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || fallback
	);
}

/** Names palette colors `palette-1`, `palette-2`, ... */
export function paletteTokens(colors: readonly string[], prefix = "palette"): ColorToken[] {
	const name = slugifyTokenName(prefix, "palette");
	return colors.map((hex, index) => ({ name: `${name}-${index + 1}`, hex }));
}

/**
 * Design Tokens Community Group format, which Figma variables and Tokens Studio import.
 * `brand-500` becomes `500` in the group `brand`. https://www.designtokens.org/tr/drafts/color/
 */
function designTokens(tokens: readonly { name: string; hex: string }[]): string {
	const root: Record<string, unknown> = {};
	for (const { name, hex } of tokens) {
		const [, group, step] = name.match(/^(.+)-(\d+)$/) ?? [];
		const target = group ? ((root[group] ??= {}) as Record<string, unknown>) : root;
		const { r, g, b } = requireColor(hex);
		target[step ?? name] = {
			$type: "color",
			$value: { colorSpace: "srgb", components: [r, g, b].map((channel) => Number(channel.toFixed(4))), alpha: 1, hex },
		};
	}
	return JSON.stringify(root, null, 2);
}

/** Colors as copy-ready CSS variables, a Tailwind v4 `@theme` block, SCSS variables, JSON or a file for Figma. */
export function formatTokens(
	tokens: readonly ColorToken[],
	format: TokenFormat,
	{ notation = "hex" }: FormatTokensOptions = {},
): string {
	const entries = tokens.map(({ name, hex }) => {
		const value = rgbToHex(requireColor(hex));
		return { name: slugifyTokenName(name), hex: value, value: notation === "oklch" ? formatOklch(value) : value };
	});
	switch (format) {
		case "css":
			return `:root {\n${entries.map(({ name, value }) => `  --${name}: ${value};`).join("\n")}\n}`;
		case "tailwind":
			return `@theme {\n${entries.map(({ name, value }) => `  --color-${name}: ${value};`).join("\n")}\n}`;
		case "scss":
			return entries.map(({ name, value }) => `$${name}: ${value};`).join("\n");
		case "figma":
			return designTokens(entries);
		case "json":
			return JSON.stringify(Object.fromEntries(entries.map(({ name, hex }) => [name, hex])), null, 2);
	}
}
