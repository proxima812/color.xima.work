import { mixColors, requireColor, rgbToHex, toHex } from "./convert";
import { decodePalette, type Random } from "./palette";

export const GRADIENT_TYPES = ["linear", "radial", "conic"] as const;
export type GradientType = (typeof GRADIENT_TYPES)[number];

/** Color space the browser blends in. `oklch` keeps the middle vivid where `srgb` turns grey. */
export const GRADIENT_SPACES = ["srgb", "oklab", "oklch"] as const;
export type GradientSpace = (typeof GRADIENT_SPACES)[number];

export interface GradientStop {
	color: string;
	/** Percent along the gradient, 0-100. */
	position: number;
}

export interface GradientSpec {
	type: GradientType;
	stops: GradientStop[];
	/** Degrees. Direction for linear, starting angle for conic, unused for radial. */
	angle: number;
	/** Center in percent, for radial and conic. */
	x: number;
	y: number;
	space: GradientSpace;
}

export interface MeshPoint {
	x: number;
	y: number;
	color: string;
}

export interface MeshSpec {
	points: MeshPoint[];
	base: string;
	/** How far each point reaches, percent. */
	spread: number;
}

export const CODE_FORMATS = ["css", "tailwind", "react"] as const;
export type CodeFormat = (typeof CODE_FORMATS)[number];

/** The declarations every output format is made from. */
export interface BackgroundStyle {
	backgroundColor?: string;
	backgroundImage: string;
}

const hex = (color: string) => rgbToHex(requireColor(color));

function round(value: number): number {
	return Math.round(value * 10) / 10;
}

export function evenStops(colors: readonly string[]): GradientStop[] {
	const last = Math.max(1, colors.length - 1);
	return colors.map((color, index) => ({ color, position: round((index / last) * 100) }));
}

export const MIN_STOPS = 2;
export const MAX_STOPS = 10;

export const DEFAULT_GRADIENT: GradientSpec = {
	type: "linear",
	stops: evenStops(["#7c3aed", "#ec4899", "#fdba74"]),
	angle: 135,
	x: 50,
	y: 50,
	space: "srgb",
};

/** The color between two stops, for adding a stop without a visible jump. */
export function colorAt(stops: readonly GradientStop[], position: number): string {
	const sorted = [...stops].sort((a, b) => a.position - b.position);
	const after = sorted.findIndex((stop) => stop.position >= position);
	if (after === -1) return hex(sorted[sorted.length - 1].color);
	if (after === 0) return hex(sorted[0].color);
	const from = sorted[after - 1];
	const to = sorted[after];
	return mixColors(from.color, to.color, (position - from.position) / (to.position - from.position));
}

/** A gradient as URL parameters: `type=linear&angle=135&stops=7c3aed.0-fdba74.100`. */
export function encodeGradient(spec: GradientSpec): string {
	const params = new URLSearchParams({ type: spec.type });
	if (spec.type !== "radial") params.set("angle", String(round(spec.angle)));
	if (spec.type !== "linear") {
		params.set("x", String(round(spec.x)));
		params.set("y", String(round(spec.y)));
	}
	if (spec.space !== "srgb") params.set("space", spec.space);
	params.set("stops", spec.stops.map(({ color, position }) => `${hex(color).slice(1)}.${Math.round(position)}`).join("-"));
	return params.toString();
}

/** Reads {@link encodeGradient} output, or `colors=` from a palette. Anything unusable becomes the default. */
export function decodeGradient(search: string): GradientSpec {
	const params = new URLSearchParams(search);
	const number = (name: "angle" | "x" | "y", max: number) => {
		const value = params.get(name);
		const parsed = Number(value);
		return value && Number.isFinite(parsed) ? Math.min(max, Math.max(0, parsed)) : DEFAULT_GRADIENT[name];
	};
	const stops = (params.get("stops") ?? "").split("-").map((part) => {
		const match = part.match(/^([0-9a-f]{6})\.(\d{1,3})$/i);
		return match && Number(match[2]) <= 100 ? { color: toHex(match[1])!, position: Number(match[2]) } : null;
	});
	const valid = stops.length >= MIN_STOPS && stops.length <= MAX_STOPS && stops.every((stop) => stop !== null);
	const palette = decodePalette(params.get("colors"));
	return {
		type: GRADIENT_TYPES.find((type) => type === params.get("type")) ?? DEFAULT_GRADIENT.type,
		stops: valid ? (stops as GradientStop[]) : palette ? evenStops(palette) : DEFAULT_GRADIENT.stops,
		angle: number("angle", 360),
		x: number("x", 100),
		y: number("y", 100),
		space: GRADIENT_SPACES.find((space) => space === params.get("space")) ?? DEFAULT_GRADIENT.space,
	};
}

export function gradientStyle(spec: GradientSpec): BackgroundStyle {
	const stops = [...spec.stops]
		.sort((a, b) => a.position - b.position)
		.map(({ color, position }) => `${hex(color)} ${round(position)}%`)
		.join(", ");
	const space = spec.space === "srgb" ? "" : ` in ${spec.space}`;
	const angle = `${round(spec.angle)}deg`;
	const center = `at ${round(spec.x)}% ${round(spec.y)}%`;
	const prelude = {
		linear: `${angle}${space}`,
		radial: `circle ${center}${space}`,
		conic: `from ${angle} ${center}${space}`,
	}[spec.type];
	return { backgroundImage: `${spec.type}-gradient(${prelude}, ${stops})` };
}

export function meshStyle({ points, base, spread }: MeshSpec): BackgroundStyle {
	return {
		backgroundColor: hex(base),
		backgroundImage: points
			.map(
				({ x, y, color }) =>
					`radial-gradient(circle at ${round(x)}% ${round(y)}%, ${hex(color)}, transparent ${round(spread)}%)`,
			)
			.join(", "),
	};
}

/** The range the mesh editor offers; links outside it are clamped. */
export const MESH_SPREAD = { min: 40, max: 90 } as const;

/** A mesh as URL parameters: `base=18181b&spread=65&points=7c3aed.28.32-22d3ee.72.68`. */
export function encodeMesh({ points, base, spread }: MeshSpec): string {
	return new URLSearchParams({
		base: hex(base).slice(1),
		spread: String(Math.round(spread)),
		points: points.map(({ color, x, y }) => [hex(color).slice(1), Math.round(x), Math.round(y)].join(".")).join("-"),
	}).toString();
}

/** Reads {@link encodeMesh} output, or null when there is no usable mesh in it. */
export function decodeMesh(search: string): MeshSpec | null {
	const params = new URLSearchParams(search);
	const points = (params.get("points") ?? "").split("-").map((part) => {
		const match = part.match(/^([0-9a-f]{6})\.(\d{1,3})\.(\d{1,3})$/i);
		if (!match || Number(match[2]) > 100 || Number(match[3]) > 100) return null;
		return { color: hex(match[1]), x: Number(match[2]), y: Number(match[3]) };
	});
	const base = toHex(params.get("base") ?? "");
	if (!base || points.length > MAX_STOPS || points.some((point) => point === null)) return null;
	const spread = Number(params.get("spread")) || 65;
	return {
		points: points as MeshPoint[],
		base,
		spread: Math.min(MESH_SPREAD.max, Math.max(MESH_SPREAD.min, spread)),
	};
}

/** Spreads colors around the box so that no two points sit on top of each other. */
export function scatterMeshPoints(colors: readonly string[], random: Random): MeshPoint[] {
	const turn = random() * 360;
	return colors.map((color, index) => {
		const angle = ((turn + (360 * index) / colors.length + (random() - 0.5) * 30) * Math.PI) / 180;
		const radius = 32 + random() * 16;
		return { color, x: Math.round(50 + Math.cos(angle) * radius), y: Math.round(50 + Math.sin(angle) * radius) };
	});
}

function arbitrary(value: string): string {
	return value.replace(/,\s+/g, ",").replace(/\s+/g, "_");
}

export function formatBackground(style: BackgroundStyle, format: CodeFormat, className = "gradient"): string {
	const { backgroundColor, backgroundImage } = style;
	switch (format) {
		case "css": {
			const layers = backgroundImage.split(/,\s+(?=[a-z-]+-gradient\()/);
			const image = layers.length > 1 ? `\n    ${layers.join(",\n    ")}` : ` ${backgroundImage}`;
			const color = backgroundColor ? `  background-color: ${backgroundColor};\n` : "";
			return `.${className} {\n${color}  background-image:${image};\n}`;
		}
		case "tailwind":
			return [backgroundColor && `bg-[${backgroundColor}]`, `bg-[${arbitrary(backgroundImage)}]`]
				.filter(Boolean)
				.join(" ");
		case "react": {
			const color = backgroundColor ? `  backgroundColor: "${backgroundColor}",\n` : "";
			return `{\n${color}  backgroundImage: "${backgroundImage}",\n}`;
		}
	}
}
