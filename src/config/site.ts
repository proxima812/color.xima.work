export const SITE_URL = (import.meta.env.PUBLIC_SITE_URL || "https://color.xima.work").replace(
	/\/$/,
	"",
);

export function normalizePath(path: string): string {
	const normalizedPath = path.startsWith("/") ? path : `/${path}`;
	return normalizedPath;
}

export function getGradientPath(slug: string): string {
	return normalizePath(`/gradient/${slug}/`);
}

export function getCollectionPath(tag: string): string {
	return normalizePath(`/collection/${tag}/`);
}

export function getCardsPath(): string {
	return normalizePath("/cards/");
}

export function getGeneratorPath(): string {
	return normalizePath("/generator/");
}

export function getGeneratorPresetsPath(): string {
	return normalizePath("/generator/presets/");
}

export function getGeneratorMeshPath(): string {
	return normalizePath("/generator/mesh/");
}

export function getGeneratorGradientPath(): string {
	return normalizePath("/generator/gradient/");
}

export function getGeneratorContrastPath(): string {
	return normalizePath("/generator/contrast/");
}

export function getGeneratorScalePath(): string {
	return normalizePath("/generator/scale/");
}

export function getGeneratorThemePath(): string {
	return normalizePath("/generator/theme/");
}

export function getGeneratorPalettePath(): string {
	return normalizePath("/generator/palette/");
}

export function getGeneratorInstagramPath(): string {
	return normalizePath("/generator/instagram/");
}

export function getDailyPath(): string {
	return normalizePath("/daily/");
}

export function getRandomPath(): string {
	return normalizePath("/random/");
}

export function getFavoritesPath(): string {
	return normalizePath("/favorites/");
}

export function getPicksPath(): string {
	return normalizePath("/picks/");
}

export function getPickPath(slug: string): string {
	return normalizePath(`/picks/${slug}/`);
}

export function getPalettesPath(): string {
	return normalizePath("/palettes/");
}

export function getPalettePath(name: string): string {
	return normalizePath(`/palettes/${name}/`);
}

export function getPantonePath(): string {
	return normalizePath("/pantone/");
}

export function getMcpPath(): string {
	return normalizePath("/mcp/");
}

/** Link preview pictures, made by `bun run og:pages`. */
export function getGradientOgImage(slug: string): string {
	return normalizePath(`/og/gradient/${slug}.jpg`);
}

export function getPaletteOgImage(name: string): string {
	return normalizePath(`/og/palette/${name}.jpg`);
}
