import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readClipboard, startSite, type Site } from "./helpers";

let site: Site;
beforeAll(async () => {
	site = await startSite();
}, 30_000);
afterAll(() => site?.close());

const routes = [
	"/",
	"/cards/",
	"/collection/mesh/",
	"/gradient/glow-siri-halo/",
	"/generator/",
	"/generator/presets/",
	"/generator/mesh/",
	"/generator/instagram/",
	"/pantone/",
	"/picks/",
	"/picks/dark-ui/",
	"/favorites/",
];

describe("every page", () => {
	for (const route of routes) {
		test(`${route} renders one h1 and throws nothing`, async () => {
			const { page, errors } = await site.open(route);
			expect(await page.locator("h1").count()).toBe(1);
			expect(errors).toEqual([]);
			await page.context().close();
		}, 20_000);
	}
});

describe("gallery", () => {
	test("search narrows the grid and copy gives the active format", async () => {
		const { page } = await site.open("/cards/");
		await page.fill("#colors-gallery-root [data-search-input]", "siri-halo");
		const card = page.locator("[data-color-slug='glow-siri-halo']");
		await card.locator("[data-copy-btn]").click();
		await card.locator("[data-copy-state=copied]").waitFor();
		expect(await readClipboard(page)).toStartWith("bg-[");
		await card.locator("[data-copy-format=css]").click();
		await card.locator("[data-copy-btn]").click();
		await page.waitForFunction(async () => (await navigator.clipboard.readText()).startsWith("."));
		expect(await readClipboard(page)).toStartWith(".radial-glow-siri-halo {");
		await page.context().close();
	}, 20_000);

	test("favorites persist across pages", async () => {
		const { page } = await site.open("/gradient/glow-siri-halo/");
		await page.click("[data-favorite-toggle]");
		await page.goto(`${site.url}/favorites/`);
		expect(await page.locator("[data-color-item]:visible").count()).toBe(1);
		await page.context().close();
	}, 20_000);
});

describe("redirect pages", () => {
	for (const route of ["/daily/", "/random/"]) {
		test(`${route} lands on a gradient`, async () => {
			const { page } = await site.open(route);
			await page.waitForURL(/\/gradient\/[^/]+\/$/);
			expect(await page.locator("h1").count()).toBe(1);
			await page.context().close();
		}, 20_000);
	}
});
