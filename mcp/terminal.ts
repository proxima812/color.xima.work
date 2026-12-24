import { bestTextColor, colorAt, evenStops, requireColor } from "@/lib/color";

/** The part of a Node output stream this needs, so tests and pipes work alike. */
type Output = Pick<NodeJS.WriteStream, "isTTY"> & { getColorDepth?: () => number };

/** 24 is truecolor, 8 is 256 colors, 0 is plain text: pipes, files, NO_COLOR, and terminals with 16 colors. */
function colorDepth(output: Output, env: NodeJS.ProcessEnv): 0 | 8 | 24 {
	if (env.NO_COLOR || env.FORCE_COLOR === "0" || env.FORCE_COLOR === "false") return 0;
	if (env.FORCE_COLOR) return env.FORCE_COLOR === "2" ? 8 : 24;
	const depth = output.isTTY ? (output.getColorDepth?.() ?? 1) : 1;
	return depth >= 24 ? 24 : depth >= 8 ? 8 : 0;
}

/** The closest color of the fixed 6x6x6 cube and the grey ramp that 256-color terminals have. */
function to256(r: number, g: number, b: number): number {
	if (Math.max(r, g, b) - Math.min(r, g, b) < 10) {
		return r < 4 ? 16 : r > 246 ? 231 : 232 + Math.min(23, Math.max(0, Math.round((r - 8) / 10)));
	}
	const level = (value: number) => (value < 48 ? 0 : value < 115 ? 1 : Math.round((value - 55) / 40));
	return 16 + 36 * level(r) + 6 * level(g) + level(b);
}

export interface Painter {
	/** Text on a color. Plain text without color support. */
	chip(text: string, background: string, color?: string): string;
	/** A strip that blends the colors from left to right. Empty without color support. */
	strip(colors: readonly string[], width?: number): string;
	/** The colors side by side as solid blocks. Empty without color support. */
	blocks(colors: readonly string[]): string;
	bold(text: string): string;
	dim(text: string): string;
	enabled: boolean;
}

export function createPainter(output: Output, env: NodeJS.ProcessEnv = process.env): Painter {
	const depth = colorDepth(output, env);
	const code = (layer: 38 | 48, color: string) => {
		const [r, g, b] = Object.values(requireColor(color)).map((channel) => Math.round(channel * 255));
		return depth === 24 ? `${layer};2;${r};${g};${b}` : `${layer};5;${to256(r, g, b)}`;
	};
	const wrap = (codes: string, text: string) => (depth ? `\x1b[${codes}m${text}\x1b[0m` : text);
	const chip = (text: string, background: string, color = bestTextColor(background)) =>
		wrap(depth ? `${code(48, background)};${code(38, color)}` : "", text);
	return {
		chip,
		strip: (colors, width = 24) => {
			if (!depth || colors.length === 0) return "";
			const stops = evenStops(colors);
			return Array.from({ length: width }, (_, index) => chip(" ", colorAt(stops, (index / (width - 1)) * 100))).join("");
		},
		blocks: (colors) => (depth ? colors.map((color) => chip("      ", color)).join("") : ""),
		bold: (text) => wrap("1", text),
		dim: (text) => wrap("2", text),
		enabled: depth > 0,
	};
}
