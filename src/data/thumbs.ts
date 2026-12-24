import { inflateSync } from "node:zlib";
import { contrastRatio, formatRatio, rgbToHex } from "@/lib/color";
import thumbs from "./thumbs.json";

/** Tiny real pictures of every gradient, taken by `scripts/mcp-thumbs.ts`. For the build and the MCP server, not for the browser. */
export const { width: THUMB_WIDTH, height: THUMB_HEIGHT } = thumbs;

let pixels: Uint8Array | undefined;

/** Red, green, blue of every pixel, line by line. Unpacked on first use. */
export function readThumb(className: string): Uint8Array {
	if (!pixels) {
		pixels = new Uint8Array(inflateSync(Buffer.from(thumbs.data, "base64")));
		const line = THUMB_WIDTH * 3;
		for (let at = 0; at < pixels.length; at++) if (at % line >= 3) pixels[at] += pixels[at - 3];
	}
	const size = THUMB_WIDTH * THUMB_HEIGHT * 3;
	const index = thumbs.classNames.indexOf(className);
	if (index < 0) throw new Error(`${className} has no picture. Run \`bun run mcp:build\`.`);
	return pixels.subarray(index * size, (index + 1) * size);
}

export const TEXT_COLORS = { black: "#09090b", white: "#ffffff" } as const;
export type TextColor = keyof typeof TEXT_COLORS;

/** The weakest contrast that black and white text meet anywhere on the gradient, borders aside. */
export function textContrast(className: string): Record<TextColor, number> {
	const thumb = readThumb(className);
	const weakest = { black: 21, white: 21 };
	for (let y = 1; y < THUMB_HEIGHT - 1; y++) {
		for (let x = 1; x < THUMB_WIDTH - 1; x++) {
			const [r, g, b] = thumb.subarray((y * THUMB_WIDTH + x) * 3);
			const color = rgbToHex({ r: r / 255, g: g / 255, b: b / 255 });
			for (const name of ["black", "white"] as const) {
				weakest[name] = Math.min(weakest[name], contrastRatio(color, TEXT_COLORS[name]));
			}
		}
	}
	return weakest;
}

/** One sentence about text on this gradient. */
export function describeTextOn(className: string): string | undefined {
	// A gradient that was just added has no picture until `bun run mcp:build`; its page must open anyway.
	if (!thumbs.classNames.includes(className)) return undefined;
	if (thumbs.seeThrough.includes(className)) return "See-through: your page shows behind it, so check text there.";
	const contrast = textContrast(className);
	const best: TextColor = contrast.black >= contrast.white ? "black" : "white";
	const spot = `${formatRatio(contrast[best])} at the weakest spot`;
	if (contrast[best] >= 4.5) return `${best === "black" ? "Black" : "White"} text reads everywhere, ${spot}.`;
	if (contrast[best] >= 3) return `Only large ${best} text reads everywhere, ${spot}. Put small text on a solid panel.`;
	return "Neither black nor white text reads everywhere. Put text on a solid panel.";
}
