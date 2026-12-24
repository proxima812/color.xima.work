interface SeoConfig {
	siteName: string;
	defaultTitle: string;
	defaultDescription: string;
	defaultOgImage: string;
	defaultOgImageAlt: string;
	/** Every link preview picture has this size, in pixels. */
	ogImageSize: { width: number; height: number };
	twitterCard: "summary_large_image";
}

export const SEO_CONFIG = {
	siteName: "color.xima",
	defaultTitle: "color.xima — gradients that vibe",
	defaultDescription:
		"Curated gradient collection for UI blocks, cards, hero sections, and modern interfaces.",
	defaultOgImage: "/og-default.jpg",
	defaultOgImageAlt: "color.xima: color palettes, gradients and themes to copy",
	ogImageSize: { width: 1200, height: 630 },
	twitterCard: "summary_large_image" as const,
} satisfies SeoConfig;
