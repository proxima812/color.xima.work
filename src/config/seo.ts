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
	defaultTitle: "One brand color to a light and dark theme - color.xima",
	defaultDescription:
		"Turn one brand color into a light and dark site theme, and copy ready palettes and CSS gradients. Free, open source, no account.",
	defaultOgImage: "/og-default.jpg",
	defaultOgImageAlt: "One brand color in, a light and dark site theme out: two sample pages next to gradients and palettes",
	ogImageSize: { width: 1200, height: 630 },
	twitterCard: "summary_large_image" as const,
} satisfies SeoConfig;
