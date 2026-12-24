import { expect, test } from "bun:test";
import { inflateSync } from "node:zlib";
import { colorDistance } from "@/lib/color";
import { catalog, getGradient } from "../../mcp/catalog";
import { gradientPicture } from "../../mcp/picture";
import thumbs from "@/data/thumbs.json";

/** Colors along the middle line of the picture, for a picture with one row. */
function middleLine(png: Uint8Array): (x: number) => string {
	const buffer = Buffer.from(png);
	const width = buffer.readUInt32BE(16);
	const at = buffer.indexOf("IDAT", 0, "latin1");
	const lines = inflateSync(buffer.subarray(at + 4, at + 4 + buffer.readUInt32BE(at - 4)));
	const stride = width * 4 + 1;
	const middle = new Uint8Array(stride);
	for (let line = 0; line <= buffer.readUInt32BE(20) / 2; line++) {
		for (let index = 1; index < stride; index++) middle[index] += lines[line * stride + index];
	}
	return (x) => `#${Buffer.from(middle.subarray(1 + x * 4, 4 + x * 4)).toString("hex")}`;
}

test("the picture shows the right gradient in the right place", () => {
	const italy = getGradient("flag-italy").className;
	const alone = middleLine(gradientPicture([italy]));
	const second = middleLine(gradientPicture([getGradient("flag-chad").className, italy]));
	for (const colorAt of [alone, (x: number) => second(40 + 112 + 8 + 40 + x)]) {
		expect(colorDistance(colorAt(14), "#009246")).toBeLessThan(0.05);
		expect(colorDistance(colorAt(56), "#ffffff")).toBeLessThan(0.05);
		expect(colorDistance(colorAt(98), "#ce2b37")).toBeLessThan(0.05);
	}
});

test("says which text reads on a gradient", () => {
	const noteFor = (name: string) => getGradient(name).textOn;
	expect(noteFor("glow-siri-halo")).toMatch(/^Black text reads everywhere, 1\d\.\d\d:1/);
	expect(noteFor("mesh-midnight-plasma")).toStartWith("White text reads everywhere");
	expect(noteFor("glass-dark")).toStartWith("See-through");
	// Deep blue next to yellow: no color works on both.
	expect(noteFor("flag-chad")).toStartWith("Neither");
	expect(catalog.filter(({ tag }) => tag === "transparent").every(({ textOn }) => textOn?.startsWith("See-through"))).toBe(true);
});

test("every gradient of the catalog has a picture", () => {
	expect(catalog.filter(({ className }) => !thumbs.classNames.includes(className))).toEqual([]);
});
