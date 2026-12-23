import { describe, expect, test } from "bun:test";
import {
	colorAt,
	createRandom,
	decodeGradient,
	decodeMesh,
	DEFAULT_GRADIENT,
	encodeGradient,
	encodeMesh,
	evenStops,
	formatBackground,
	gradientStyle,
	meshStyle,
	scatterMeshPoints,
	type GradientSpec,
} from "@/lib/color";

const spec: GradientSpec = {
	type: "linear",
	stops: evenStops(["#7c3aed", "cyan", "#fff"]),
	angle: 135,
	x: 50,
	y: 50,
	space: "srgb",
};

describe("gradient builder", () => {
	test("writes valid CSS for every type and color space", () => {
		const image = (patch: Partial<GradientSpec>) => gradientStyle({ ...spec, ...patch }).backgroundImage;
		expect(image({})).toBe("linear-gradient(135deg, #7c3aed 0%, #00ffff 50%, #ffffff 100%)");
		expect(image({ type: "radial", x: 20 })).toStartWith("radial-gradient(circle at 20% 50%, ");
		expect(image({ type: "conic", space: "oklch" })).toStartWith("conic-gradient(from 135deg at 50% 50% in oklch, ");
	});

	test("sorts stops and rejects bad colors", () => {
		const stops = [
			{ color: "#fff", position: 80 },
			{ color: "#000", position: 10 },
		];
		expect(gradientStyle({ ...spec, stops }).backgroundImage).toContain("#000000 10%, #ffffff 80%");
		expect(() => gradientStyle({ ...spec, stops: evenStops(["red", "url(x)"]) })).toThrow("is not a color");
	});

	test("formats keep the same value", () => {
		const style = gradientStyle(spec);
		expect(formatBackground(style, "css", "hero")).toBe(`.hero {\n  background-image: ${style.backgroundImage};\n}`);
		expect(formatBackground(style, "tailwind")).toBe("bg-[linear-gradient(135deg,#7c3aed_0%,#00ffff_50%,#ffffff_100%)]");
		expect(formatBackground(style, "react")).toContain(`backgroundImage: "${style.backgroundImage}"`);
	});

	test("mesh puts one layer per point over the base color", () => {
		const points = scatterMeshPoints(["#7c3aed", "#22d3ee", "#f472b6"], createRandom(1));
		for (const { x, y } of points) {
			expect(x).toBeWithin(0, 101);
			expect(y).toBeWithin(0, 101);
		}
		const css = formatBackground(meshStyle({ points, base: "#18181b", spread: 60 }), "css");
		expect(css.match(/radial-gradient\(/g)).toHaveLength(3);
		expect(css).toContain("background-color: #18181b;");
		expect(css.split("\n")).toHaveLength(7);
	});

	test("a link round-trips every type", () => {
		for (const type of ["linear", "radial", "conic"] as const) {
			const original: GradientSpec = { ...spec, type, x: type === "linear" ? 50 : 20, angle: type === "radial" ? 135 : 40, space: "oklch", stops: evenStops(["#7c3aed", "#22d3ee"]) };
			expect(decodeGradient(encodeGradient(original))).toEqual(original);
		}
	});

	test("a link takes a palette, and junk becomes the default", () => {
		expect(decodeGradient("colors=111111-ffffff").stops).toEqual(evenStops(["#111111", "#ffffff"]));
		for (const junk of ["", "stops=zz.0-111111.50", "stops=111111.0", "stops=111111.0-222222.900", "type=evil&angle=NaN&x=&space=lab"]) {
			expect(decodeGradient(junk)).toEqual(DEFAULT_GRADIENT);
		}
		expect(decodeGradient("angle=9999&x=-5")).toMatchObject({ angle: 360, x: 0 });
	});

	test("a mesh link round-trips, and junk is not a mesh", () => {
		const mesh = { base: "#18181b", spread: 60, points: [{ color: "#7c3aed", x: 0, y: 100 }, { color: "#22d3ee", x: 72, y: 8 }] };
		expect(decodeMesh(encodeMesh(mesh))).toEqual(mesh);
		expect(decodeMesh("base=18181b&spread=999&points=7c3aed.1.2")!.spread).toBe(90);
		for (const junk of ["", "seed=7c3aed,22d3ee", "base=18181b&points=", "base=18181b&points=7c3aed.1.900", "points=7c3aed.1.2"]) {
			expect(decodeMesh(junk)).toBeNull();
		}
	});

	test("colorAt reads between, on and outside the stops", () => {
		const stops = [
			{ color: "#ffffff", position: 80 },
			{ color: "#000000", position: 20 },
		];
		expect(colorAt(stops, 0)).toBe("#000000");
		expect(colorAt(stops, 20)).toBe("#000000");
		expect(colorAt(stops, 100)).toBe("#ffffff");
		expect(colorAt(stops, 50)).toMatch(/^#([0-9a-f]{2})\1\1$/);
	});
});
