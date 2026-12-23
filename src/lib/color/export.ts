import { formatOklch, requireColor, rgbToHex } from "./convert";

export const TOKEN_FORMATS = ["css", "tailwind", "scss", "json"] as const;
export type TokenFormat = (typeof TOKEN_FORMATS)[number];

export interface ColorToken {
	/** Kebab-case, without any prefix: `brand-500`. */
	name: string;
	hex: string;
}

export interface FormatTokensOptions {
	/** How values are written. JSON always keeps hex. */
	notation?: "hex" | "oklch";
}

export function slugifyTokenName(name: string): string {
	return (
		name
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || "color"
	);
}

/** Names palette colors `palette-1`, `palette-2`, ... */
export function paletteTokens(colors: readonly string[], prefix = "palette"): ColorToken[] {
	const name = slugifyTokenName(prefix);
	return colors.map((hex, index) => ({ name: `${name}-${index + 1}`, hex }));
}

/** Colors as copy-ready CSS variables, a Tailwind v4 `@theme` block, SCSS variables or JSON. */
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
		case "json":
			return JSON.stringify(Object.fromEntries(entries.map(({ name, hex }) => [name, hex])), null, 2);
	}
}
