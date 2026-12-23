import { describe, expect, test } from "bun:test";
import { colorDistance, confusedPairs, simulateVision, VISION_TYPES } from "@/lib/color";

describe("color blindness", () => {
	test("grays look the same to everyone", () => {
		for (const type of VISION_TYPES) {
			for (const gray of ["#000000", "#808080", "#ffffff"]) {
				expect(colorDistance(simulateVision(gray, type), gray)).toBeLessThan(0.01);
			}
		}
	});

	test("red and green of similar lightness merge without red or green cones, not without blue ones", () => {
		const pair = ["#d62728", "#2ca02c"];
		expect(confusedPairs(pair, "deuteranopia")).toEqual([["#d62728", "#2ca02c"]]);
		expect(confusedPairs(pair, "tritanopia")).toEqual([]);
	});

	test("colors that were already close are not reported", () => {
		for (const type of VISION_TYPES) expect(confusedPairs(["#ff0000", "#fa0505"], type)).toEqual([]);
	});

	test("black and white never merge", () => {
		for (const type of VISION_TYPES) expect(confusedPairs(["#000", "#fff"], type)).toEqual([]);
	});
});
