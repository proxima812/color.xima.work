import {
	colorDistance,
	hexToOklch,
	maxChroma,
	mixColors,
	normalizeHue,
	oklchToHex,
	requireColor,
	rgbToHex,
	toHex,
} from "./convert";

export const HARMONIES = [
	"analogous",
	"monochromatic",
	"complementary",
	"split-complementary",
	"triadic",
	"tetradic",
] as const;
export type Harmony = (typeof HARMONIES)[number];

/** Hue offsets from the base color, in degrees. */
const HUE_OFFSETS: Record<Harmony, number[]> = {
	analogous: [0, 25, -25, 50, -50],
	monochromatic: [0],
	complementary: [0, 180],
	"split-complementary": [0, 150, 210],
	triadic: [0, 120, 240],
	tetradic: [0, 90, 180, 270],
};

export const MIN_PALETTE_SIZE = 2;
export const MAX_PALETTE_SIZE = 10;
export const DEFAULT_PALETTE_SIZE = 5;

const DARKEST = 0.27;
const LIGHTEST = 0.94;

/** The lightness at which a hue can be most vivid: about 0.45 for blue, 0.97 for yellow. */
function purestLightness(hue: number): number {
	let best = 0;
	let bestChroma = -1;
	for (let l = 0.3; l < 0.99; l += 0.03) {
		const chroma = maxChroma(l, hue);
		if (chroma > bestChroma) {
			best = l;
			bestChroma = chroma;
		}
	}
	return best;
}

function clampSize(size: number): number {
	return Math.min(MAX_PALETTE_SIZE, Math.max(MIN_PALETTE_SIZE, Math.round(size)));
}

/**
 * A palette that contains `base` unchanged and runs from dark to light. Every color takes a different
 * lightness, so even a monochromatic palette has a usable text, accent and background color. Muted
 * bases give muted palettes: the share of available chroma is copied, not the chroma itself.
 */
export function createPalette(
	base: string,
	harmony: Harmony = "analogous",
	size: number = DEFAULT_PALETTE_SIZE,
): string[] {
	const count = clampSize(size);
	const baseHex = rgbToHex(requireColor(base));
	const color = hexToOklch(baseHex);
	const limit = maxChroma(color.l, color.h);
	const vividness = limit > 0 ? Math.min(1, color.c / limit) : 0;

	const slots = Array.from(
		{ length: count },
		(_, index) => DARKEST + ((LIGHTEST - DARKEST) * index) / (count - 1),
	);
	const baseSlot = slots.reduce(
		(best, l, index) => (Math.abs(l - color.l) < Math.abs(slots[best] - color.l) ? index : best),
		0,
	);
	const offsets = HUE_OFFSETS[harmony];
	// Blues stay clean when dark and yellows when light; the other way round gives mud. So the harmony's
	// hues are handed out by the lightness that suits them, not in the order they appear.
	const hues = slots
		.filter((_, index) => index !== baseSlot)
		.map((_, index) => normalizeHue(color.h + offsets[(index + 1) % offsets.length]))
		.map((hue) => ({ hue, lightness: purestLightness(hue) }))
		.sort((a, b) => a.lightness - b.lightness)
		.map(({ hue }) => hue);

	return slots.map((slotLightness, index) => {
		if (index === baseSlot) return baseHex;
		// Bases outside the ramp (near black or near white) must not end up between their neighbors.
		const shifted =
			index < baseSlot ? Math.min(slotLightness, color.l - 0.03) : Math.max(slotLightness, color.l + 0.03);
		const l = Math.min(0.985, Math.max(0.12, shifted));
		const h = hues[index < baseSlot ? index : index - 1];
		// The two ends work as ink and paper, so they carry less color than the accents between them.
		const strength = index === 0 || index === count - 1 ? 0.6 : 0.95;
		return oklchToHex({ l, c: maxChroma(l, h) * vividness * strength, h });
	});
}

export type Random = () => number;

/** Small deterministic generator (mulberry32), so a seed always gives the same palette. */
export function createRandom(seed: number): Random {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export interface RandomPaletteOptions {
	size?: number;
	/** Leave out for a random harmony. */
	harmony?: Harmony;
	/** `locked[i]` keeps that hex at position `i`; the first locked color sets the hue of the rest. */
	locked?: ReadonlyArray<string | null | undefined>;
	random?: Random;
}

export function randomPalette(options: RandomPaletteOptions = {}): string[] {
	const { size = DEFAULT_PALETTE_SIZE, locked = [], random = Math.random } = options;
	const harmony = options.harmony ?? HARMONIES[Math.floor(random() * HARMONIES.length)];
	const anchor = locked.find((entry): entry is string => Boolean(entry));

	let hue = random() * 360;
	let vividness = 0.45 + random() * 0.55;
	if (anchor) {
		const color = hexToOklch(anchor);
		const limit = maxChroma(color.l, color.h);
		// A grey anchor has no hue to follow, so the rest stay random but quiet.
		if (color.c > 0.01) {
			const offsets = HUE_OFFSETS[harmony];
			hue = color.h + offsets[Math.floor(random() * offsets.length)] + (random() - 0.5) * 16;
			vividness = Math.min(1, Math.max(0.12, (color.c / limit) * (0.8 + random() * 0.4)));
		} else {
			vividness *= 0.5;
		}
	}
	const h = normalizeHue(hue);
	const l = 0.42 + random() * 0.36;
	const palette = createPalette(oklchToHex({ l, c: maxChroma(l, h) * vividness, h }), harmony, size);
	return palette.map((hex, index) => {
		const kept = locked[index];
		return kept ? rgbToHex(requireColor(kept)) : hex;
	});
}

/** `["#7c3aed", "#22d3ee"]` -> `7c3aed-22d3ee`, short enough for a shareable URL. */
export function encodePalette(colors: readonly string[]): string {
	return colors.map((color) => rgbToHex(requireColor(color)).slice(1)).join("-");
}

/** Reads {@link encodePalette} output, tolerating commas and `#`. `null` when it is not a palette. */
export function decodePalette(value: string | null | undefined): string[] | null {
	if (!value) return null;
	const colors = value.split(/[-,]/).map((part) => (/^#?[0-9a-f]{6}$/i.test(part.trim()) ? toHex(part) : null));
	if (colors.length < MIN_PALETTE_SIZE || colors.length > MAX_PALETTE_SIZE) return null;
	return colors.every((color) => color !== null) ? (colors as string[]) : null;
}

/** Adds one color in the widest perceptual gap between neighbors. `index` is where it was inserted. */
export function insertPaletteColor(colors: readonly string[]): { colors: string[]; index: number } {
	let index = 1;
	let widest = -1;
	for (let i = 1; i < colors.length; i += 1) {
		const gap = colorDistance(colors[i - 1], colors[i]);
		if (gap > widest) {
			index = i;
			widest = gap;
		}
	}
	const next = [...colors];
	next.splice(index, 0, mixColors(colors[index - 1], colors[index]));
	return { colors: next, index };
}

/** Each amount runs from -1 to 1, and 0 changes nothing. */
export interface PaletteAdjustment {
	/** Turns every hue around the wheel, 1 is half a turn. */
	hue?: number;
	/** -1 is gray, 1 is twice as vivid. */
	vividness?: number;
	lightness?: number;
	/** -1 is cooler, 1 is warmer. Tints grays too. */
	warmth?: number;
}

/** Shifts a whole palette at once. The order from dark to light stays the same. */
export function adjustPalette(
	colors: readonly string[],
	{ hue = 0, vividness = 0, lightness = 0, warmth = 0 }: PaletteAdjustment,
): string[] {
	return colors.map((color) => {
		const hex = rgbToHex(requireColor(color));
		if (!hue && !vividness && !lightness && !warmth) return hex;
		const { l, c, h } = hexToOklch(hex);
		const chroma = c * (1 + vividness);
		const angle = ((h + hue * 180) * Math.PI) / 180;
		// Blue to orange is one straight line in OKLab.
		const a = chroma * Math.cos(angle) + warmth * 0.025;
		const b = chroma * Math.sin(angle) + warmth * 0.07;
		return oklchToHex({
			l: lightness > 0 ? l + (1 - l) * lightness * 0.6 : l * (1 + lightness * 0.6),
			c: Math.hypot(a, b),
			h: normalizeHue((Math.atan2(b, a) * 180) / Math.PI),
		});
	});
}
