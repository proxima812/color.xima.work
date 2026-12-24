import { CSS_COLOR_NAMES } from "./named";

/** sRGB, each channel 0-1. May leave that range while a color is still outside the sRGB gamut. */
export interface Rgb {
	r: number;
	g: number;
	b: number;
}

/** OKLCH: lightness 0-1, chroma 0-0.4 or so, hue in degrees 0-360. */
export interface Oklch {
	l: number;
	c: number;
	h: number;
}

const ACHROMATIC = 0.0005;

function clamp01(value: number): number {
	return Math.min(1, Math.max(0, value));
}

export function normalizeHue(hue: number): number {
	return ((hue % 360) + 360) % 360;
}

function toLinear(channel: number): number {
	const abs = Math.abs(channel);
	return abs <= 0.04045 ? channel / 12.92 : Math.sign(channel) * ((abs + 0.055) / 1.055) ** 2.4;
}

function fromLinear(channel: number): number {
	const abs = Math.abs(channel);
	return abs <= 0.0031308 ? channel * 12.92 : Math.sign(channel) * (1.055 * abs ** (1 / 2.4) - 0.055);
}

/** Light intensity instead of gamma-encoded sRGB, for math on physical light. */
export function linearRgb({ r, g, b }: Rgb): Rgb {
	return { r: toLinear(r), g: toLinear(g), b: toLinear(b) };
}

export function rgbFromLinear({ r, g, b }: Rgb): Rgb {
	return { r: fromLinear(r), g: fromLinear(g), b: fromLinear(b) };
}

/** Björn Ottosson's OKLab matrices: https://bottosson.github.io/posts/oklab/ */
function rgbToOklab({ r, g, b }: Rgb): [number, number, number] {
	const lr = toLinear(r);
	const lg = toLinear(g);
	const lb = toLinear(b);
	const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
	const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
	const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	];
}

export function rgbToOklch(rgb: Rgb): Oklch {
	const [l, a, b] = rgbToOklab(rgb);
	const c = Math.hypot(a, b);
	if (c < ACHROMATIC) return { l: clamp01(l), c: 0, h: 0 };
	return { l: clamp01(l), c, h: normalizeHue((Math.atan2(b, a) * 180) / Math.PI) };
}

function oklchToRawRgb({ l, c, h }: Oklch): Rgb {
	const radians = (h * Math.PI) / 180;
	const a = c * Math.cos(radians);
	const b = c * Math.sin(radians);
	const lp = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const mp = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const sp = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return {
		r: fromLinear(4.0767416621 * lp - 3.3077115913 * mp + 0.2309699292 * sp),
		g: fromLinear(-1.2684380046 * lp + 2.6097574011 * mp - 0.3413193965 * sp),
		b: fromLinear(-0.0041960863 * lp - 0.7034186147 * mp + 1.707614701 * sp),
	};
}

function inGamut({ r, g, b }: Rgb): boolean {
	const slack = 0.0001;
	return [r, g, b].every((channel) => channel >= -slack && channel <= 1 + slack);
}

/** The most chroma sRGB can show at this lightness and hue. */
export function maxChroma(l: number, h: number): number {
	if (l <= 0 || l >= 1) return 0;
	let low = 0;
	let high = 0.4;
	for (let step = 0; step < 20; step += 1) {
		const middle = (low + high) / 2;
		if (inGamut(oklchToRawRgb({ l, c: middle, h }))) low = middle;
		else high = middle;
	}
	return low;
}

/** Converts to sRGB; colors outside the gamut lose chroma, never lightness or hue. */
export function oklchToRgb(color: Oklch): Rgb {
	const l = clamp01(color.l);
	let rgb = oklchToRawRgb({ ...color, l });
	if (!inGamut(rgb)) rgb = oklchToRawRgb({ l, c: maxChroma(l, color.h), h: color.h });
	return { r: clamp01(rgb.r), g: clamp01(rgb.g), b: clamp01(rgb.b) };
}

export function rgbToHex({ r, g, b }: Rgb): string {
	return `#${[r, g, b]
		.map((channel) =>
			Math.round(clamp01(channel) * 255)
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
}

export function oklchToHex(color: Oklch): string {
	return rgbToHex(oklchToRgb(color));
}

function hslToRgb(h: number, s: number, l: number): Rgb {
	const a = s * Math.min(l, 1 - l);
	const channel = (n: number) => {
		const k = (n + normalizeHue(h) / 30) % 12;
		return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
	};
	return { r: channel(0), g: channel(8), b: channel(4) };
}

function parseHex(hex: string): Rgb | null {
	if (!/^(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(hex)) return null;
	const full = hex.length <= 4 ? [...hex].map((digit) => digit + digit).join("") : hex;
	const channel = (start: number) => Number.parseInt(full.slice(start, start + 2), 16) / 255;
	return { r: channel(0), g: channel(2), b: channel(4) };
}

/** `50%` -> 0.5 * percentBase, `128` -> 128 / divisor. */
function parseChannel(token: string, divisor: number, percentBase = 1): number | null {
	if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?%?$/.test(token)) return null;
	const value = Number.parseFloat(token);
	return token.endsWith("%") ? (value / 100) * percentBase : value / divisor;
}

function parseHueToken(token: string): number | null {
	const match = token.match(/^([+-]?(?:\d+\.?\d*|\.\d+))(deg|turn|rad|grad)?$/);
	if (!match) return null;
	const factor = { deg: 1, turn: 360, rad: 180 / Math.PI, grad: 0.9 }[match[2] ?? "deg"] ?? 1;
	return Number.parseFloat(match[1]) * factor;
}

/**
 * Parses what people actually paste: hex with or without `#`, `rgb()`, `hsl()`, `oklch()` and CSS
 * color names, also in two words ("dark green"). Alpha is accepted and ignored. Returns `null` for anything else.
 */
export function parseColor(input: string): Rgb | null {
	const text = input.trim().toLowerCase();
	const named = CSS_COLOR_NAMES.get(text.replace(/(?<=[a-z])[\s-]+(?=[a-z])/g, ""));
	if (named) return parseHex(named.slice(1));
	const hex = parseHex(text.replace(/^#/, ""));
	if (hex) return hex;

	const match = text.match(/^(rgba?|hsla?|oklch)\((.+)\)$/);
	if (!match) return null;
	const tokens = match[2].split("/")[0].split(/[\s,]+/).filter(Boolean);
	if (tokens.length < 3 || tokens.length > 4) return null;

	if (match[1].startsWith("rgb")) {
		const [r, g, b] = tokens.map((token) => parseChannel(token, 255));
		if (r === null || g === null || b === null) return null;
		return { r: clamp01(r), g: clamp01(g), b: clamp01(b) };
	}
	if (match[1].startsWith("hsl")) {
		const h = parseHueToken(tokens[0]);
		const s = parseChannel(tokens[1], 100);
		const l = parseChannel(tokens[2], 100);
		if (h === null || s === null || l === null) return null;
		return hslToRgb(h, clamp01(s), clamp01(l));
	}
	const l = parseChannel(tokens[0], 1);
	const c = parseChannel(tokens[1], 1, 0.4);
	const h = parseHueToken(tokens[2]);
	if (l === null || c === null || h === null) return null;
	return oklchToRgb({ l, c: Math.max(0, c), h: normalizeHue(h) });
}

/** Any supported color string to `#rrggbb`, or `null`. */
export function toHex(input: string): string | null {
	const rgb = parseColor(input);
	return rgb && rgbToHex(rgb);
}

/**
 * Every different color in a piece of text, in order: a list, CSS, or a link from another palette tool.
 * Codes without `#` count only when nothing is marked as a color, because ordinary text can look like them.
 */
export function findColors(text: string): string[] {
	const marked = text.match(/\b(?:rgba?|hsla?|oklch)\([^()]+\)|#[0-9a-f]{3,8}(?![0-9a-z])/gi);
	const plain = marked ?? text.match(/(?<![0-9a-z])[0-9a-f]{6}(?![0-9a-z])/gi);
	const names = () => {
		// "red blue" is two colors and "dark green, light gray" is two as well, so try both ways to split.
		const lists = [/[\s,;]+/, /[\n,;]+/].map((separator) => text.split(separator).filter((word) => word.trim()));
		return lists.find((words) => words.every((word) => toHex(word))) ?? [];
	};
	const colors = (plain ?? names()).map(toHex).filter((color) => color !== null);
	return [...new Set(colors)];
}

/** Opacity from 0 to 1 of a color as people write it: `#rrggbbaa`, `rgb(... / 50%)`, `rgba(..., 0.5)`. */
export function alphaOf(token: string): number {
	const hex = token.match(/^#?(?:[0-9a-f]{3}([0-9a-f])|[0-9a-f]{6}([0-9a-f]{2}))$/i);
	if (hex) return Number.parseInt(hex[1] ? hex[1] + hex[1] : hex[2], 16) / 255;
	const alpha = token.match(/^(?:rgba?|hsla?|oklch)\((?:.*\/\s*|(?:[^,]+,){3}\s*)([\d.]+)(%?)\s*\)$/i);
	if (!alpha) return 1;
	return Number.parseFloat(alpha[1]) / (alpha[2] ? 100 : 1);
}

/** Like {@link parseColor}, but throws a message worth showing to the person who typed the color. */
export function requireColor(input: string): Rgb {
	const rgb = parseColor(input);
	if (!rgb) {
		throw new Error(
			`"${input}" is not a color. Use hex (#7c3aed), rgb(), hsl(), oklch() or a CSS color name.`,
		);
	}
	return rgb;
}

export function hexToOklch(input: string): Oklch {
	return rgbToOklch(requireColor(input));
}

function trim(value: number, digits: number): string {
	return String(Number(value.toFixed(digits)));
}

export function formatRgb(input: string): string {
	const { r, g, b } = requireColor(input);
	return `rgb(${[r, g, b].map((channel) => Math.round(channel * 255)).join(" ")})`;
}

export function formatHsl(input: string): string {
	const { r, g, b } = requireColor(input);
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const delta = max - min;
	const l = (max + min) / 2;
	let h = 0;
	if (delta > 0) {
		if (max === r) h = ((g - b) / delta) % 6;
		else if (max === g) h = (b - r) / delta + 2;
		else h = (r - g) / delta + 4;
	}
	const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
	return `hsl(${Math.round(normalizeHue(h * 60)) % 360} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
}

export function formatOklch(input: string): string {
	const { l, c, h } = hexToOklch(input);
	return `oklch(${trim(l * 100, 2)}% ${trim(c, 4)} ${trim(h, 2)})`;
}

/** Perceptual distance (Euclidean in OKLab). About 0.02 is just noticeable, 0.1 is clearly different. */
export function colorDistance(a: string, b: string): number {
	const first = rgbToOklab(requireColor(a));
	const second = rgbToOklab(requireColor(b));
	return Math.hypot(first[0] - second[0], first[1] - second[1], first[2] - second[2]);
}

/** The closest CSS color name, for labels. It is a hint, not an exact match. */
export function nearestColorName(input: string): string {
	let best = "";
	let bestDistance = Number.POSITIVE_INFINITY;
	const color = hexToOklch(input);
	for (const [name, hex] of CSS_COLOR_NAMES) {
		const named = hexToOklch(hex);
		// CSS has few dark names, so by distance alone a dark brown is closest to a dark blue-grey.
		// A wrong hue, or a grey for something with a hue, is worse than a wrong lightness.
		const apart = Math.abs(((color.h - named.h + 540) % 360) - 180) / 180;
		const wrong = Math.min(color.c, named.c) > 0.03 ? apart * 0.4 : Math.abs(color.c - named.c);
		// Pale tints have plenty of names, and there distance alone is right.
		const distance = colorDistance(input, hex) + (color.l > 0.88 ? 0 : wrong);
		if (distance < bestDistance) {
			best = name;
			bestDistance = distance;
		}
	}
	return best;
}

/** Mixes through OKLCH along the shorter hue arc, so the middle of blue and yellow is green, not grey. */
export function mixColors(a: string, b: string, amount = 0.5): string {
	const from = hexToOklch(a);
	const to = hexToOklch(b);
	// Greys have no hue of their own; borrow the other color's.
	const start = from.c === 0 ? to.h : from.h;
	const end = to.c === 0 ? from.h : to.h;
	const arc = ((end - start + 540) % 360) - 180;
	return oklchToHex({
		l: from.l + (to.l - from.l) * amount,
		c: from.c + (to.c - from.c) * amount,
		h: normalizeHue(start + arc * amount),
	});
}
