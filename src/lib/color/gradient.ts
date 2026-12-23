import { requireColor, rgbToHex } from "./convert";
import type { Random } from "./palette";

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
