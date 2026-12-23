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

describe("small screens", () => {
	for (const width of [320, 375, 430, 640, 768]) {
		test(`no page scrolls sideways at ${width}px`, async () => {
			const { page } = await site.open("/", { viewport: { width, height: 800 } });
			const overflowing: string[] = [];
			for (const route of routes) {
				await page.goto(site.url + route);
				const extra = await page.evaluate(
					() => document.documentElement.scrollWidth - window.innerWidth,
				);
				if (extra > 0) overflowing.push(`${route} +${extra}px`);
			}
			expect(overflowing).toEqual([]);
			await page.context().close();
		}, 60_000);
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

describe("search overlay", () => {
	test("opens from the magnifier icon and links to a gradient", async () => {
		const { page } = await site.open("/");
		await page.locator("[data-search-open] svg").click();
		await page.fill("[data-search-overlay] [data-search-input]", "siri-halo");
		await page.locator("[data-search-results] a").first().click();
		await page.waitForURL(/\/gradient\/glow-siri-halo\/$/);
		await page.context().close();
	}, 20_000);
});

describe("mesh generator", () => {
	test("clicking the canvas adds a point there, clicking a point does not", async () => {
		const { page } = await site.open("/generator/mesh/");
		const canvas = page.locator("[data-mesh-preview]");
		const box = (await canvas.boundingBox())!;
		await canvas.click({ position: { x: box.width * 0.8, y: box.height * 0.1 } });
		expect(await page.textContent("[data-mesh-count]")).toBe("3 / 10");
		expect(await page.textContent("[data-mesh-code=css]")).toContain("circle at 80% 10%");
		await page.locator("[data-point-handle]").first().click();
		expect(await page.textContent("[data-mesh-count]")).toBe("3 / 10");
		await page.context().close();
	}, 20_000);
});
