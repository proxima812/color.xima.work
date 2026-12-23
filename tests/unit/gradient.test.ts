import { describe, expect, test } from "bun:test";
import {
	createRandom,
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
});
