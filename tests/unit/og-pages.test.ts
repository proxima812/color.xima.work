import { expect, test } from "bun:test";
import sharp from "sharp";
import { compareOgPages } from "../../scripts/og-pages";

test("every gradient and ready palette has an up-to-date link preview picture", async () => {
	const { make, remove } = await compareOgPages();
	const fix = "Run `bun run og:pages` and commit public/og/ and scripts/og-pages.json. Missing or out of date";
	expect(make, fix).toEqual([]);
	expect(remove, "These pictures belong to no page. Run `bun run og:pages` and commit the result").toEqual([]);
});

test("the pictures are 1200 by 630 and small enough to clone", async () => {
	const files = [...new Bun.Glob("public/og/**/*.jpg").scanSync(".")];
	const wrong: string[] = [];
	let bytes = 0;
	for (const file of files) {
		const { width, height, format } = await sharp(file).metadata();
		if (width !== 1200 || height !== 630 || format !== "jpeg") wrong.push(`${file}: ${format} ${width}x${height}`);
		bytes += Bun.file(file).size;
	}
	expect(wrong).toEqual([]);
	expect(bytes / files.length).toBeLessThan(14_000);
});
