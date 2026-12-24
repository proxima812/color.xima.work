import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Page } from "playwright-core";
import colors from "@/data/colors.json";
import { readyPalettes } from "@/data/palettes";
import { contrastRatio, evenStops, GRADIENT_SPACES, GRADIENT_TYPES, gradientStyle, hexToOklch, meshStyle } from "@/lib/color";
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
	"/generator/gradient/",
	"/generator/palette/",
	"/generator/contrast/",
	"/generator/scale/",
	"/generator/theme/",
	"/generator/presets/",
	"/generator/mesh/",
	"/generator/instagram/",
	"/mcp/",
	"/palettes/",
	"/palettes/bakery-morning/",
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

describe("link previews", () => {
	test("every page has a picture that exists, with its size and a description", async () => {
		const pages = [...new Bun.Glob("**/*.html").scanSync("dist")];
		const wrong: string[] = [];
		const used = new Set<string>();
		for (const file of pages) {
			const html = await Bun.file(`dist/${file}`).text();
			const meta = (name: string) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1];
			const image = meta("og:image");
			// Redirect pages have no head of their own.
			if (!image) {
				if (!html.includes('http-equiv="refresh"') && !/^(daily|random)\//.test(file)) wrong.push(`${file}: no og:image`);
				continue;
			}
			const { pathname } = new URL(image);
			used.add(pathname);
			const complete =
				meta("twitter:card") === "summary_large_image" &&
				meta("twitter:image") === image &&
				meta("og:image:width") === "1200" &&
				meta("og:image:height") === "630" &&
				meta("og:image:alt") &&
				meta("twitter:image:alt") === meta("og:image:alt");
			if (!complete) wrong.push(`${file}: incomplete metadata`);
			if (!(await Bun.file(`dist${pathname}`).exists())) wrong.push(`${file}: ${pathname} is missing`);
			const own = file.match(/^(gradient|palettes)\/([^/]+)\/index\.html$/);
			if (own && pathname !== `/og/${own[1] === "palettes" ? "palette" : "gradient"}/${own[2]}.jpg`) wrong.push(`${file}: shares ${pathname}`);
		}
		expect(wrong).toEqual([]);
		expect(used.size).toBe(colors.length + readyPalettes.length + 2);
	});
});

describe("titles", () => {
	test("the landing page and the gallery say what they are", async () => {
		const head = async (route: string) => {
			const html = await Bun.file(`dist${route}index.html`).text();
			return { title: html.match(/<title>([^<]*)/)![1], description: html.match(/<meta name="description" content="([^"]*)"/)![1], canonical: html.match(/rel="canonical" href="([^"]*)"/)![1] };
		};
		const home = await head("/");
		expect(home.title).toContain("One brand color to a light and dark theme");
		expect(home.description).toContain(`${colors.length} CSS gradients`);
		expect(new URL(home.canonical).pathname).toBe("/");
		const cards = await head("/cards/");
		expect(cards.title).toContain(`${colors.length} CSS gradients`);
		expect(new URL(cards.canonical).pathname).toBe("/cards/");
		for (const { title, description } of [home, cards]) {
			expect(title.length).toBeLessThanOrEqual(60);
			expect(description.length).toBeLessThanOrEqual(160);
		}
	});
});

describe("MCP page", () => {
	test("shows the exchange above the install steps, with both pictures", async () => {
		const { page } = await site.open("/mcp/", { viewport: { width: 320, height: 800 } });
		expect(await page.locator("h2").first().textContent()).toBe("How it looks");
		const example = page.locator("[data-mcp-example]");
		expect(await example.locator("ol ol a").count()).toBe(3);
		await example.locator("figure img").scrollIntoViewIfNeeded();
		await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("[data-mcp-example] img")].every((image) => image.complete && image.naturalWidth > 0));
		await example.locator("ol ol a").nth(1).click();
		await page.waitForURL("**/generator/palette/?colors=4b3b57-f2a7bb-b8a1e3-a5dccb-fff7f9");
		await page.context().close();
	});
});

describe("accessibility", () => {
	test("axe finds nothing serious on any page", async () => {
		const axe = await Bun.file(require.resolve("axe-core/axe.min.js")).text();
		const { page } = await site.open("/");
		const problems: string[] = [];
		for (const route of [...routes, "/404.html"]) {
			await page.goto(site.url + route);
			await page.evaluate(axe);
			const found = await page.evaluate(async () => {
				const { axe } = window as unknown as { axe: typeof import("axe-core") };
				// The contrast table and the contrast checker show weak pairs on purpose.
				const { violations } = await axe.run({ exclude: [["[data-palette-contrast]"], ["[data-contrast-sample]"], ["[data-contrast-fixes] [aria-hidden]"]] });
				return violations
					.filter(({ impact }) => impact === "serious" || impact === "critical")
					.flatMap(({ id, nodes }) => nodes.map((node) => `${id}: ${node.target.join(" ")}`));
			});
			problems.push(...found.map((problem) => `${route} ${problem}`));
		}
		expect(problems).toEqual([]);
		await page.context().close();
	}, 90_000);
});

describe("keyboard focus", () => {
	test("every stop of the Tab key shows the ring, on every page", async () => {
		const { page } = await site.open("/");
		const invisible = new Set<string>();
		for (const route of routes) {
			// Long lists repeat the same control, so a page is judged by its first 70 stops and its last 12.
			for (const [key, stops] of [["Tab", 70], ["Shift+Tab", 12]] as const) {
				await page.goto(site.url + route);
				for (let stop = 0; stop < stops; stop++) {
					await page.keyboard.press(key);
					const problem = await page.evaluate(() => {
						const active = document.activeElement;
						// Inside the starter site the ring is the starter's own.
						if (!active || active === document.body || active.tagName === "IFRAME") return null;
						const ringed = (element: Element | null) => {
							if (!element) return false;
							const { outlineStyle, outlineWidth } = getComputedStyle(element);
							return outlineStyle === "solid" && Number.parseFloat(outlineWidth) >= 2;
						};
						// A field inside a box, or a hidden native input, puts the ring on the box around it.
						if (ringed(active) || ringed(active.parentElement)) return null;
						return `${active.tagName} ${active.getAttribute("aria-label") ?? active.textContent?.trim().slice(0, 40)}`;
					});
					if (problem) invisible.add(`${route} ${problem}`);
				}
			}
		}
		expect([...invisible]).toEqual([]);
		await page.context().close();
	}, 90_000);

	test("the header hides on the way down, comes back on the way up, and never hides the focus", async () => {
		const { page } = await site.open("/mcp/", { reducedMotion: "reduce" });
		const opacity = () => page.locator("[data-header-shell]").evaluate((header) => getComputedStyle(header).opacity);
		const scroll = async (to: number) => {
			await page.evaluate((top) => window.scrollTo(0, top), to);
			await page.waitForFunction(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
		};
		await scroll(900);
		expect(await opacity()).toBe("0");
		await scroll(600);
		expect(await opacity()).toBe("1");
		await page.locator("header a[href='/generator/theme/']").focus();
		await page.keyboard.press("Tab");
		await scroll(1200);
		expect(await opacity()).toBe("1");
		await page.context().close();
	});

	test("the first stop skips the header", async () => {
		const { page } = await site.open("/generator/theme/");
		await page.keyboard.press("Tab");
		expect(await page.evaluate(() => document.activeElement?.textContent)).toBe("Skip to content");
		await page.keyboard.press("Enter");
		await page.keyboard.press("Tab");
		expect(await page.evaluate(() => Boolean(document.activeElement?.closest("main")))).toBe(true);
		await page.context().close();
	});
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
	test("on a phone the first gradient is on the first screen and the filters are one row", async () => {
		const { page } = await site.open("/cards/?tag=flag", { viewport: { width: 390, height: 844 } });
		// A family from the link is scrolled into sight.
		const chip = (await page.locator("[data-tag-filter=flag]").boundingBox())!;
		expect(chip.x).toBeGreaterThanOrEqual(0);
		expect(chip.x + chip.width).toBeLessThanOrEqual(390);
		await page.goto(`${site.url}/cards/`);
		expect(await page.textContent("h1")).toContain(`${colors.length} CSS gradients`);
		const tops = await page.locator("[data-tag-filter]").evaluateAll((all) => all.map((button) => Math.round(button.getBoundingClientRect().top)));
		expect(new Set(tops).size).toBe(1);
		const preview = (await page.locator("[data-color-item] [aria-hidden=true]").first().boundingBox())!;
		expect(preview.y + preview.height).toBeLessThan(844);
		await page.context().close();
	}, 20_000);

	test("a link with a search does not shift the page, and the grid always shows in the end", async () => {
		const context = await site.browser.newContext({ viewport: { width: 390, height: 844 } });
		const page = await context.newPage();
		await page.route("**/data/catalog.json", async (route) => {
			await Bun.sleep(200);
			await route.continue();
		});
		await page.addInitScript(() => {
			const shifts: number[] = ((window as unknown as { shifts: number[] }).shifts = []);
			// Only Chrome measures this.
			if (!PerformanceObserver.supportedEntryTypes.includes("layout-shift")) return;
			new PerformanceObserver((list) => {
				for (const entry of list.getEntries()) shifts.push((entry as unknown as { value: number }).value);
			}).observe({ type: "layout-shift", buffered: true });
		});
		const grid = page.locator("#colors-grid");
		for (const search of ["?tag=other", "?q=siri-halo", "?color=7c3aed"]) {
			await page.goto(`${site.url}/cards/${search}`);
			await page.waitForFunction(() => getComputedStyle(document.querySelector("#colors-grid")!).visibility === "visible");
			await page.waitForTimeout(200);
			const shift = await page.evaluate(() => (window as unknown as { shifts: number[] }).shifts.reduce((sum, value) => sum + value, 0));
			expect(shift, search).toBeLessThan(0.02);
		}

		// Sooner than the 3 seconds after which it shows anyway.
		await page.route("**/data/catalog.json", (route) => route.abort());
		await page.goto(`${site.url}/cards/?q=blue`);
		await page.locator("[data-colors-count]", { hasText: "could not load" }).waitFor();
		expect(await grid.evaluate((element) => getComputedStyle(element).visibility)).toBe("visible");
		await page.route("**/_astro/*.js", (route) => route.abort());
		await page.goto(`${site.url}/cards/?tag=flag`);
		await page.waitForFunction(() => getComputedStyle(document.querySelector("#colors-grid")!).visibility === "visible", null, { timeout: 2000 });
		await context.close();
	}, 20_000);

	test("the format switch stays on one line inside its card", async () => {
		const { page } = await site.open("/cards/");
		for (const width of [320, 640, 768, 820, 1024]) {
			await page.setViewportSize({ width, height: 900 });
			const { height, spare } = await page.locator("[data-color-item]").first().evaluate((card) => {
				const format = card.querySelector("[data-copy-format=tailwind]")!.getBoundingClientRect();
				return { height: format.height, spare: card.getBoundingClientRect().right - parseFloat(getComputedStyle(card).paddingRight) - format.right };
			});
			expect(height, `${width}px`).toBeLessThan(30);
			expect(spare, `${width}px`).toBeGreaterThanOrEqual(0);
		}
		await page.context().close();
	}, 20_000);

	test("on a phone Tab brings each filter into sight", async () => {
		const { page } = await site.open("/cards/", { viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
		await page.focus("[data-tag-filter=all]");
		const chips = await page.locator("[data-tag-filter]").count();
		for (let position = 1; position < chips; position += 1) {
			await page.keyboard.press("Tab");
			const { left, right } = await page.evaluate(() => {
				const { left, right } = document.activeElement!.getBoundingClientRect();
				return { left, right };
			});
			expect(left).toBeGreaterThanOrEqual(0);
			// The fade covers the last 56 pixels.
			expect(Math.floor(right)).toBeLessThanOrEqual(390 - 56);
		}
		await page.context().close();
	}, 20_000);

	test("search narrows the grid and copy gives the active format", async () => {
		const { page } = await site.open("/cards/");
		await page.fill("#colors-gallery-root [data-search-input]", "siri-halo");
		const card = page.locator("[data-color-slug='glow-siri-halo']");
		await card.locator("[data-copy-btn]").click();
		await card.locator("[data-copy-state=copied]").waitFor();
		expect(await readClipboard(page)).toStartWith("bg-[");
		await card.locator("[data-copy-format=css]").click();
		await card.locator("[data-copy-btn]").click();
		await page.waitForFunction(async () => ((window as { copied?: string }).copied ?? (await navigator.clipboard.readText())).startsWith("."));
		expect(await readClipboard(page)).toStartWith(".radial-glow-siri-halo {");
		await page.context().close();
	}, 20_000);

	test("the search and the family are in the link, and Back brings them back", async () => {
		const { page, errors } = await site.open("/cards/");
		const visible = () => page.locator("[data-color-item]:visible").evaluateAll((cards) => cards.map((card) => (card as HTMLElement).dataset.colorSlug));
		await page.fill("#colors-gallery-root [data-search-input]", "grainy blue");
		await page.click("[data-tag-filter=noise]");
		await page.locator("[data-colors-count]", { hasNotText: `Showing ${colors.length} of` }).waitFor();
		expect(new URL(page.url()).search).toBe("?q=grainy+blue&tag=noise");
		const found = await visible();
		expect(found[0]).toBe("noise-overlay-blue");

		await page.goto(`${site.url}/gradient/noise-overlay-blue/`);
		await page.goBack();
		await page.locator("[data-colors-count]", { hasText: `Showing ${found.length} of` }).waitFor();
		expect(await visible()).toEqual(found);
		expect(await page.inputValue("#colors-gallery-root [data-search-input]")).toBe("grainy blue");
		expect(await page.getAttribute("[data-tag-filter=noise]", "aria-pressed")).toBe("true");

		await page.fill("#colors-gallery-root [data-search-input]", "");
		await page.click("[data-tag-filter=all]");
		expect(new URL(page.url()).search).toBe("");
		expect((await visible()).length).toBe(colors.length);
		await page.goto(`${site.url}/cards/?tag=nope`);
		expect((await visible()).length).toBe(colors.length);
		expect(errors).toEqual([]);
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

describe("gradient builder", () => {
	test("Chrome accepts every background it can write", async () => {
		const stops = evenStops(["#7c3aed", "#22d3ee", "#fff"]);
		const images = GRADIENT_TYPES.flatMap((type) =>
			GRADIENT_SPACES.map((space) => gradientStyle({ type, space, stops, angle: 40, x: 30, y: 70 }).backgroundImage),
		);
		const points = [
			{ x: 1, y: 2, color: "red" },
			{ x: 9, y: 9, color: "blue" },
		];
		images.push(meshStyle({ base: "#000", spread: 60, points }).backgroundImage);
		const { page } = await site.open("/");
		const rejected = await page.evaluate(
			(values) => values.filter((value) => !CSS.supports("background-image", value)),
			images,
		);
		expect(rejected).toEqual([]);
		await page.context().close();
	}, 20_000);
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

describe("search overlay by keyboard", () => {
	const field = "[data-search-overlay] [data-search-input]";
	const selected = (page: Page) =>
		page.evaluate((selector) => {
			const input = document.querySelector(selector)!;
			const option = document.getElementById(input.getAttribute("aria-activedescendant")!);
			const all = [...document.querySelectorAll("[data-search-results] [role=option]")];
			return { position: all.indexOf(option!), marked: all.filter((item) => item.getAttribute("aria-selected") === "true").length, focused: document.activeElement === input, href: option?.getAttribute("href") };
		}, field);

	test("arrows move the selection around the list and Enter opens it", async () => {
		const { page, errors } = await site.open("/");
		await page.focus("[data-search-open]");
		await page.keyboard.press("Enter");
		await page.locator(field).fill("mesh");
		await page.locator("[data-search-results] a").nth(7).waitFor();
		expect(await page.getAttribute(field, "aria-expanded")).toBe("true");
		expect(await page.textContent("[data-search-status]")).toBe("8 results");
		expect(await selected(page)).toMatchObject({ position: 0, marked: 1, focused: true });
		await page.keyboard.press("ArrowUp");
		expect(await selected(page)).toMatchObject({ position: 7, marked: 1 });
		await page.keyboard.press("ArrowDown");
		await page.keyboard.press("ArrowDown");
		const second = await selected(page);
		expect(second).toMatchObject({ position: 1, marked: 1, focused: true });
		await page.keyboard.press("Enter");
		await page.waitForURL(`**${second.href}`);
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("Enter before the results are there waits for them", async () => {
		const { page } = await site.open("/");
		await page.route("**/data/catalog.json", async (route) => {
			await Bun.sleep(400);
			await route.continue();
		});
		await page.click("[data-search-open]");
		await page.fill(field, "siri-halo");
		await page.keyboard.press("Enter");
		await page.waitForURL("**/gradient/glow-siri-halo/");
		await page.context().close();
	}, 20_000);

	test("a slip still finds the tool or the palette first", async () => {
		const { page } = await site.open("/");
		await page.click("[data-search-open]");
		const first = page.locator("[data-search-results] a").first();
		for (const [typo, title] of [["contarst", "Contrast checker"], ["palete", "Palette generator"], ["gradeint", "Gradient generator"], ["bakry", "Bakery morning"]]) {
			await page.fill(field, typo);
			await first.filter({ hasText: title }).waitFor();
		}
		await page.fill(field, "gradeint");
		expect(await page.locator("[data-search-results] a[href^='/gradient/']").count()).toBe(0);
		await page.context().close();
	}, 20_000);

	test("nothing found has no list, Tab stays inside, and Esc gives focus back", async () => {
		const { page } = await site.open("/");
		await page.click("[data-search-open]");
		await page.fill(field, "qqqqqqqq");
		await page.locator("[data-search-status]", { hasText: "Nothing found" }).waitFor();
		expect(await page.getAttribute(field, "aria-expanded")).toBe("false");
		expect(await page.getAttribute(field, "aria-activedescendant")).toBeNull();
		await page.keyboard.press("Enter");
		expect(new URL(page.url()).pathname).toBe("/");
		await page.keyboard.press("Tab");
		expect(await page.evaluate(() => document.activeElement!.hasAttribute("data-search-close"))).toBe(true);
		await page.keyboard.press("Tab");
		expect(await page.evaluate(() => document.activeElement!.hasAttribute("data-search-input"))).toBe(true);
		await page.keyboard.press("Escape");
		expect(await page.evaluate(() => document.activeElement!.hasAttribute("data-search-open"))).toBe(true);
		await page.context().close();
	}, 20_000);

	test("axe accepts the open search, with and without results", async () => {
		const axe = await Bun.file(require.resolve("axe-core/axe.min.js")).text();
		const { page } = await site.open("/");
		await page.evaluate(axe);
		await page.click("[data-search-open]");
		for (const query of ["", "mesh"]) {
			await page.fill(field, query);
			if (query) await page.locator("[data-search-results] a").nth(7).waitFor();
			const found = await page.evaluate(async () => {
				const { axe } = window as unknown as { axe: typeof import("axe-core") };
				return (await axe.run("[data-search-overlay]")).violations.map(({ id, nodes }) => `${id}: ${nodes[0].html}`);
			});
			expect(found, query).toEqual([]);
		}
		await page.context().close();
	}, 20_000);
});

describe("tools in the header search", () => {
	test("a tool comes first and opens; a color search is left alone", async () => {
		const { page, errors } = await site.open("/");
		await page.click("[data-search-open]");
		const input = page.locator("[data-search-overlay] [data-search-input]");
		const links = page.locator("[data-search-results] a");
		const hrefs = () => links.evaluateAll((all) => all.map((link) => link.getAttribute("href")!));
		await input.fill("mesh");
		// Eight rows mean the gradients have arrived too.
		await links.nth(7).waitFor();
		expect((await hrefs())[0]).toBe("/generator/mesh/");
		expect((await hrefs()).filter((href) => href.startsWith("/gradient/mesh-")).length).toBeGreaterThan(4);
		await input.fill("dark green");
		expect((await hrefs()).every((href) => /^\/(gradient|palettes)\/./.test(href))).toBe(true);
		await input.fill("contrast");
		await links.first().click();
		await page.waitForURL("**/generator/contrast/");
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);
});

describe("landing hero", () => {
	const button = (page: Page, mode: string) =>
		page.locator(`[data-hero-preview=${mode}] :text-is("Start free")`).evaluate((element) => getComputedStyle(element).backgroundColor);

	test("a typed or picked color repaints both samples and opens its theme by keyboard", async () => {
		const { page, errors } = await site.open("/");
		const field = page.locator("[data-hero-color]");
		await field.fill("nope");
		await field.press("Enter");
		expect(await page.locator("[data-hero-error]").isVisible()).toBe(true);
		expect(new URL(page.url()).pathname).toBe("/");
		await page.locator("[data-hero-picker]").fill("#2563eb");
		expect(await field.inputValue()).toBe("#2563eb");
		expect(await page.locator("[data-hero-error]").isVisible()).toBe(false);
		await field.fill("#0f766e");
		// The samples follow on the next frame.
		await page.waitForFunction(() => document.querySelector<HTMLElement>("[data-hero-preview=dark]")!.style.getPropertyValue("--t-primary") === "#0f766e");
		expect(await button(page, "light")).toBe("rgb(15, 118, 110)");
		expect(await button(page, "dark")).toBe("rgb(15, 118, 110)");
		await field.press("Enter");
		await page.waitForURL("**/generator/theme/?color=*0f766e");
		expect(await page.inputValue("[data-theme-brand]")).toBe("#0f766e");
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("opens the theme page without JavaScript, which says that it shows an example", async () => {
		const { page } = await site.open("/", { javaScriptEnabled: false });
		expect(await page.locator("[data-hero-picker]").isVisible()).toBe(false);
		await page.fill("[data-hero-color]", "#0f766e");
		await page.click("[data-hero-form] button");
		await page.waitForURL("**/generator/theme/?color=%230f766e");
		expect(await page.locator("noscript p", { hasText: "needs JavaScript to use your color" }).isVisible()).toBe(true);
		await page.context().close();
	}, 20_000);
});

describe("landing marquee", () => {
	test("each row shows its own family, the one the caption links to", async () => {
		const { page } = await site.open("/");
		const rows = await page.locator(".marquee").evaluateAll((all) =>
			all.map((row) => [...new Set([...row.querySelectorAll("a")].map((link) => link.getAttribute("href")!.split("/")[2]))]),
		);
		const families = ["linear", "conic", "mesh"];
		expect(rows.length).toBe(families.length);
		for (const [index, family] of families.entries()) {
			expect(rows[index].length).toBe(12);
			expect(rows[index].every((slug) => slug.startsWith(`${family}-`))).toBe(true);
			expect(await page.locator(`p a[href="/collection/${family}/"]`).count()).toBe(1);
		}
		await page.context().close();
	}, 20_000);
});

describe("shortcut hint", () => {
	const agents = {
		Cmd: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
		Ctrl: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
	};
	for (const [key, userAgent] of Object.entries(agents)) {
		test(`says ${key} where that is the key, and leaves phones alone`, async () => {
			const { page } = await site.open("/cards/", { userAgent });
			const hints = page.locator("[data-shortcut-hint]");
			expect(await hints.evaluateAll((all) => all.map((hint) => (hint as HTMLElement).innerText.replace(/\s+/g, "")))).toEqual([`${key}+K`, `${key}+K`]);
			await page.setViewportSize({ width: 390, height: 844 });
			expect(await page.locator("[data-shortcut-hint]:visible").count()).toBe(0);
			await page.context().close();
		}, 20_000);
	}
});

describe("unknown address", () => {
	test("answers 404 and leads back to the catalog", async () => {
		const { page } = await site.open("/cards/");
		const response = await page.goto(new URL("/gradient/no-such-gradient/", page.url()).toString());
		expect(response!.status()).toBe(404);
		await page.getByRole("link", { name: "Browse gradients", exact: true }).click();
		await page.waitForURL(/\/cards\//);
		await page.context().close();
	}, 20_000);
});

describe("palette as an image", () => {
	test("PNG and SVG download with the palette's colors", async () => {
		const { page } = await site.open("/generator/palette/?colors=111111-ff0000-eeeeee");
		const download = async (format: string) => {
			const [file] = await Promise.all([page.waitForEvent("download"), page.click(`[data-palette-download=${format}]`)]);
			expect(file.suggestedFilename()).toBe(`palette-111111-ff0000-eeeeee.${format}`);
			return Buffer.from(await Bun.file((await file.path())!).arrayBuffer());
		};
		expect((await download("svg")).toString()).toContain('fill="#ff0000"');
		const png = await download("png");
		const pixel = await page.evaluate(async (base64) => {
			const image = new Image();
			image.src = `data:image/png;base64,${base64}`;
			await image.decode();
			const canvas = document.createElement("canvas");
			canvas.width = image.width;
			canvas.height = image.height;
			const context = canvas.getContext("2d")!;
			context.drawImage(image, 0, 0);
			return [image.width, image.height, ...context.getImageData(image.width / 2, 100, 1, 1).data];
		}, png.toString("base64"));
		expect(pixel).toEqual([2400, 1260, 255, 0, 0, 255]);
		await page.context().close();
	}, 20_000);
});

describe("files for Figma", () => {
	const file = async (page: Page, name: string) => {
		const [download] = await Promise.all([page.waitForEvent("download"), page.click(`[data-figma-file=${name}]`)]);
		expect(download.suggestedFilename()).toBe(`${name}.json`);
		return Bun.file((await download.path())!).json();
	};

	test("a palette, a scale and both halves of a theme download", async () => {
		const { page } = await site.open("/generator/palette/?colors=111111-ff0000-eeeeee");
		await page.click("[data-export-format=figma]");
		expect((await file(page, "palette")).palette["2"].$value.components).toEqual([1, 0, 0]);
		await page.goto(`${site.url}/generator/scale/?color=7c3aed&name=violet`);
		await page.click("[data-scale-format=figma]");
		expect((await file(page, "scale")).violet["600"].$value.hex).toBe("#7c3aed");
		await page.goto(`${site.url}/generator/theme/?color=7c3aed`);
		const [light, dark] = [await file(page, "light"), await file(page, "dark")];
		expect(light.primary.$value.hex).toBe("#7c3aed");
		expect(Object.keys(light)).toEqual(Object.keys(dark));
		expect(light.background).not.toEqual(dark.background);
		await page.context().close();
	}, 20_000);
});

describe("color blindness", () => {
	test("the palette page names the colors that merge", async () => {
		const { page } = await site.open("/generator/palette/?colors=d62728-2ca02c-1f77b4");
		const note = (type: string) => page.textContent(`[data-palette-vision=${type}] [data-vision-note]`);
		expect(await note("deuteranopia")).toContain("#d62728 and #2ca02c");
		expect(await note("tritanopia")).toBe("No colors merge.");
		expect(await page.locator("[data-palette-vision=protanopia] [data-vision-strip] > *").count()).toBe(3);
		await page.context().close();
	});
});

describe("gradient as an image", () => {
	const corner = async (page: Page, selector: string) => {
		const [file] = await Promise.all([page.waitForEvent("download"), page.click(selector)]);
		const base64 = Buffer.from(await Bun.file((await file.path())!).arrayBuffer()).toString("base64");
		return page.evaluate(async (data) => {
			const image = new Image();
			image.src = `data:image/png;base64,${data}`;
			await image.decode();
			const canvas = document.createElement("canvas");
			canvas.width = image.width;
			canvas.height = image.height;
			const context = canvas.getContext("2d")!;
			context.drawImage(image, 0, 0);
			return [image.width, image.height, ...context.getImageData(1, 1, 1, 1).data];
		}, base64);
	};

	test("the gradient and mesh generators download a PNG in their colors", async () => {
		const { page } = await site.open("/generator/gradient/?type=linear&angle=90&colors=ff0000-0000ff");
		expect(await corner(page, "[data-builder-png]")).toEqual([2560, 1600, 255, 0, 0, 255]);
		await page.goto(`${site.url}/generator/mesh/`);
		const [width, height, , , , alpha] = await corner(page, "[data-mesh-png]");
		expect([width, height, alpha]).toEqual([2000, 2000, 255]);
		await page.context().close();
	}, 20_000);
});

describe("Pantone", () => {
	test("a color of the year opens as a palette and as a theme", async () => {
		const { page } = await site.open("/pantone/");
		await page.click("#y2023 a:has-text('Palette')");
		await page.waitForURL("**/generator/palette/?colors=*bb2649*");
		await page.goBack();
		expect(await page.textContent("#y2021 dl")).toContain("#F5DF4D");
		await page.click("#y2021 a:has-text('Palette')");
		await page.waitForURL("**/generator/palette/?colors=*939597-f5df4d*");
		await page.goBack();
		await page.click("#y2023 a:has-text('Theme')");
		await page.waitForURL("**/generator/theme/?color=bb2649");
		await page.context().close();
	});
});

describe("ready palettes", () => {
	test("search, mood and the link narrow the list; copy and save work", async () => {
		const { page } = await site.open("/palettes/");
		const names = () => page.locator("[data-palette-name]:visible").evaluateAll((cards) => cards.map((card) => (card as HTMLElement).dataset.paletteName));
		const all = (await names()).length;
		expect(all).toBeGreaterThan(50);

		await page.fill("[data-palettes-search]", "bakery");
		expect((await names())[0]).toBe("bakery-morning");
		expect(new URL(page.url()).search).toBe("?q=bakery");
		await page.click("[data-palettes-copy]:visible >> nth=0");
		expect(await readClipboard(page)).toBe("#3b2314, #a4501f, #e8a24c, #f6d9a8, #fff8ec");
		await page.click("[data-palettes-save]:visible >> nth=0");

		const dark = readyPalettes.filter(({ tag }) => tag === "dark").length;
		await page.click("[data-palettes-mood=dark]");
		await page.fill("[data-palettes-search]", "");
		expect((await names()).length).toBe(dark);
		await page.reload();
		expect((await names()).length).toBe(dark);

		await page.goto(`${site.url}/palettes/?q=zzzz`);
		expect(await page.locator("[data-palettes-empty]").isVisible()).toBe(true);
		await page.goto(`${site.url}/favorites/`);
		await page.click("[data-saved-palettes-list] a");
		await page.waitForURL("**/generator/palette/?colors=3b2314-a4501f-e8a24c-f6d9a8-fff8ec");
		await page.context().close();
	});
});

describe("palette page", () => {
	test("opens from the list, copies a color and the code, saves, and leads on", async () => {
		const { page, errors } = await site.open("/palettes/?q=bakery");
		await page.click("[data-palette-name=bakery-morning] a >> nth=0");
		await page.waitForURL("**/palettes/bakery-morning/");
		expect(await page.textContent("h1")).toBe("Bakery morning");
		expect(await page.getAttribute("meta[name=description]", "content")).toContain("A warm color palette for bakery, cafe, and food projects: #3b2314");

		await page.click("[data-copy-text='#a4501f']");
		expect(await readClipboard(page)).toBe("#a4501f");
		await page.click("[aria-label='Copy the code for Tailwind CSS v4']");
		expect(await readClipboard(page)).toContain("--color-bakery-morning-2: #a4501f;");

		await page.click("[aria-label='Copy the prompt']");
		expect(await readClipboard(page)).toContain("Use this palette for my site: #3b2314, #a4501f,");

		const save = page.locator("[data-palette-page-save]");
		await save.click();
		await page.reload();
		await page.locator("[data-palette-page-save][aria-pressed=true]").waitFor();

		const similar = await page.locator("main a[href^='/palettes/']:has(ul, span)").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
		expect(similar.filter((href) => href !== "/palettes/")).toHaveLength(3);
		await page.click("text=Edit palette");
		await page.waitForURL("**/generator/palette/?colors=3b2314-a4501f-e8a24c-f6d9a8-fff8ec");
		expect(errors).toEqual([]);
		await page.context().close();
	});
});

describe("saved palettes", () => {
	test("a palette saved in the generator opens from Favorites and can be removed", async () => {
		const { page } = await site.open("/generator/palette/?colors=1a1a40-d62728-ffe9c9");
		const save = page.locator("[data-palette-save]");
		await save.click();
		expect(await save.getAttribute("aria-pressed")).toBe("true");
		await page.click("[data-palette-generate]");
		expect(await save.getAttribute("aria-pressed")).toBe("false");

		await page.goto(`${site.url}/favorites/`);
		expect(await page.locator("[data-favorites-empty]").isVisible()).toBe(false);
		expect((await page.locator("[data-favorites-count]").textContent())!.trim()).toBe("1");
		await page.click("[data-saved-palettes-list] a");
		await page.waitForURL("**/generator/palette/?colors=1a1a40-d62728-ffe9c9");
		expect(await save.getAttribute("aria-pressed")).toBe("true");

		await page.goBack();
		await page.click("[data-saved-palettes-list] button");
		await page.locator("[data-favorites-empty]").waitFor();
		expect(await page.locator("[data-saved-palettes-list] li").count()).toBe(0);
		await page.context().close();
	});
});

describe("saved gradients", () => {
	test("a gradient and a mesh saved in their generators open from Favorites and can be removed", async () => {
		const { page, errors } = await site.open("/generator/gradient/?type=linear&angle=90&stops=ff0000.0-0000ff.100");
		const save = page.locator("[data-save-gradient]");
		await save.click();
		expect(await save.getAttribute("aria-pressed")).toBe("true");
		await page.click("[data-builder-reverse]");
		expect(await save.getAttribute("aria-pressed")).toBe("false");

		await page.goto(`${site.url}/generator/mesh/?base=101010&spread=60&points=ff8800.20.30-0088ff.70.70`);
		await save.click();
		await page.goto(`${site.url}/favorites/`);
		expect((await page.locator("[data-favorites-count]").textContent())!.trim()).toBe("2");
		const saved = page.locator("[data-saved-custom-list] a");
		expect(await saved.nth(1).evaluate((link) => getComputedStyle(link).backgroundImage)).toBe(
			"linear-gradient(90deg, rgb(255, 0, 0) 0%, rgb(0, 0, 255) 100%)",
		);
		await saved.nth(0).click();
		await page.waitForURL("**/generator/mesh/?base=101010&spread=60&points=ff8800.20.30-0088ff.70.70");
		await page.goBack();
		await page.click("[aria-label='Remove mesh gradient']");
		await page.click("[aria-label='Remove linear gradient']");
		await page.locator("[data-favorites-empty]").waitFor();
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);
});

describe("stars badge", () => {
	test("shows no placeholder when GitHub does not answer", async () => {
		const { page } = await site.open("/mcp/");
		await page.route("https://api.github.com/**", (request) => request.fulfill({ status: 403, json: {} }));
		await page.evaluate(() => localStorage.clear());
		await page.reload({ waitUntil: "networkidle" });
		expect((await page.locator("[data-api]").textContent())!.trim()).toMatch(/^[\d.k,]*$/);
		await page.context().close();
	});
});

describe("search in the generators and the header", () => {
	for (const [route, input, option] of [
		["/generator/presets/", "[data-gradient-search]", "[data-gradient-option]"],
		["/generator/instagram/", "[data-instagram-catalog-search]", "[data-instagram-catalog-option]"],
	]) {
		test(`${route} finds words and colors, and an empty box restores the list`, async () => {
			const { page } = await site.open(route);
			const first = (text: string) => page.locator(`${option}:visible`).first().filter({ hasText: text }).waitFor();
			await page.fill(input, "ocean");
			await first("ocean");
			expect(await page.locator(`${option}:visible`).count()).toBeGreaterThan(10);
			await page.fill(input, "#ff0000");
			await page.waitForFunction((selector) => document.querySelectorAll(`${selector}:not([hidden])`).length > 300, option);
			await page.fill(input, "");
			await first("glow-titanium-desert");
			await page.click(`${option}:visible >> nth=1`);
			expect(await page.locator(`${option}[aria-pressed=true]`).textContent()).toContain("glow-siri-halo");
			await page.context().close();
		});
	}

	test("the header search shows the gradient and takes a color", async () => {
		const { page } = await site.open("/generator/");
		await page.keyboard.press("Control+k");
		await page.fill("[data-search-overlay] [data-search-input]", "#7c3aed");
		const result = page.locator("[data-search-results] a").first();
		await result.waitFor();
		const image = await result.locator("span").first().evaluate((node) => getComputedStyle(node).backgroundImage);
		expect(image).toContain("gradient(");
		await page.context().close();
	});
});

describe("Instagram post", () => {
	test("the headline follows the background until a color is picked", async () => {
		const { page } = await site.open("/generator/instagram/");
		const input = page.locator("[data-instagram-text-color]");
		const colorIs = (hex: string, rgb: string) =>
			page.waitForFunction(
				([hex, rgb]) =>
					document.querySelector<HTMLInputElement>("[data-instagram-text-color]")!.value === hex &&
					document.querySelector<HTMLElement>("[data-instagram-text-content]")!.style.color === rgb,
				[hex, rgb],
			);

		await colorIs("#09090b", "rgb(9, 9, 11)");
		await page.click("[data-instagram-source=solid]");
		await page.click('[data-instagram-solid-preset][data-color="#27272a"]');
		await colorIs("#ffffff", "rgb(255, 255, 255)");

		await input.fill("#ff0000");
		await page.click('[data-instagram-solid-preset][data-color="#ffffff"]');
		await page.waitForTimeout(300);
		expect(await input.inputValue()).toBe("#ff0000");
		await page.context().close();
	});
});

describe("palette order", () => {
	const colorsIn = (page: Page) => new URL(page.url()).searchParams.get("colors");

	test("a color moves by drag, one undo puts it back, and its lock goes with it", async () => {
		const { page, errors } = await site.open("/generator/palette/?colors=111111-ff0000-eeeeee");
		const lock = (index: number) => page.locator(`[data-palette-swatch="${index}"] [data-swatch-lock]`);
		await lock(0).click();
		const handle = (await page.locator('[data-palette-swatch="0"] [data-swatch-move]').boundingBox())!;
		const target = (await page.locator('[data-palette-swatch="2"]').boundingBox())!;
		await page.mouse.move(handle.x + 10, handle.y + 10);
		await page.mouse.down();
		await page.mouse.move(target.x + 20, target.y + 50, { steps: 8 });
		await page.mouse.up();
		await page.waitForURL("**/?colors=ff0000-eeeeee-111111", { timeout: 5000 });
		expect(await lock(2).getAttribute("aria-pressed")).toBe("true");
		await page.click("[data-palette-undo]");
		expect(colorsIn(page)).toBe("111111-ff0000-eeeeee");
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("the arrow keys move a color and keep hold of it", async () => {
		const { page } = await site.open("/generator/palette/?colors=111111-ff0000-eeeeee");
		await page.focus('[data-palette-swatch="0"] [data-swatch-move]');
		await page.keyboard.press("ArrowRight");
		await page.keyboard.press("ArrowRight");
		await page.keyboard.press("ArrowRight");
		await page.waitForURL("**/?colors=ff0000-eeeeee-111111", { timeout: 5000 });
		await page.keyboard.press("ArrowUp");
		await page.waitForURL("**/?colors=ff0000-111111-eeeeee", { timeout: 5000 });
		await page.context().close();
	}, 20_000);
});

describe("adjusting the palette", () => {
	test("a slider moves every unlocked color, the middle restores them, undo is one step", async () => {
		const { page, errors } = await site.open("/generator/palette/?colors=132154-7c3aed-f48ecd");
		const slide = (value: number) =>
			page.locator("[data-adjust=lightness]").evaluate((element, next) => {
				const input = element as HTMLInputElement;
				for (const step of [next / 2, next]) {
					input.value = String(step);
					input.dispatchEvent(new Event("input", { bubbles: true }));
				}
				input.dispatchEvent(new Event("change", { bubbles: true }));
			}, value);
		const hexes = () => page.locator("[data-palette-swatch]:not([hidden]) [data-swatch-hex]").allTextContents();
		await page.click('[data-palette-swatch="1"] [data-swatch-lock]');
		await slide(60);
		const lighter = await hexes();
		expect(lighter[1]).toBe("#7c3aed");
		expect(hexToOklch(lighter[0]).l).toBeGreaterThan(hexToOklch("#132154").l + 0.1);
		await page.click("[data-palette-undo]");
		expect(await hexes()).toEqual(["#132154", "#7c3aed", "#f48ecd"]);
		expect(await page.inputValue("[data-adjust=lightness]")).toBe("0");
		await slide(-60);
		await slide(0);
		expect(await hexes()).toEqual(["#132154", "#7c3aed", "#f48ecd"]);
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);
});

describe("typing a color code", () => {
	const type = async (page: Page, selector: string, value: string) => {
		await page.fill(selector, value);
		await page.keyboard.press("Tab");
	};

	test("the gradient and mesh generators take a typed color and drop a wrong one", async () => {
		const { page, errors } = await site.open("/generator/gradient/?type=linear&angle=90&colors=ff0000-0000ff");
		const first = "[data-builder-stop='0'] [data-stop-text]";
		await type(page, first, "tomato");
		expect(await page.textContent("[data-builder-code]")).toContain("#ff6347");
		await type(page, first, "nope");
		expect(await page.inputValue(first)).toBe("#ff6347");
		await page.click("[data-builder-reverse]");
		expect(await page.inputValue(first)).toBe("#0000ff");

		await page.goto(`${site.url}/generator/mesh/`);
		await type(page, "[aria-label='Code of point 1 color']", "#ABCDEF");
		await type(page, "[data-mesh-base-text]", "white");
		const background = await page.locator("[data-mesh-preview]").evaluate((element) => {
			const { backgroundColor, backgroundImage } = getComputedStyle(element);
			return backgroundColor + backgroundImage;
		});
		expect(background).toContain("rgb(255, 255, 255)");
		expect(background).toContain("rgb(171, 205, 239)");
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);
});

describe("palette from an image", () => {
	const colorsIn = (page: Page) => new URL(page.url()).searchParams.get("colors");
	const svg = (body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200">${body}</svg>`);

	test("a picked file becomes the palette, undo brings the old one back", async () => {
		const { page, errors } = await site.open("/generator/palette/");
		const before = colorsIn(page);
		await page.setInputFiles("[data-palette-image]", {
			name: "flag.svg",
			mimeType: "image/svg+xml",
			buffer: svg('<rect width="200" height="200" fill="#1e3a8a"/><rect x="200" width="200" height="200" fill="#fbbf24"/>'),
		});
		await page.waitForURL(/colors=1e3a8a-fbbf24/);
		await page.click("[data-palette-undo]");
		expect(colorsIn(page)).toBe(before);
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("a broken file explains itself and keeps the palette", async () => {
		const { page } = await site.open("/generator/palette/");
		const before = colorsIn(page);
		await page.setInputFiles("[data-palette-image]", { name: "a.png", mimeType: "image/png", buffer: Buffer.from("nope") });
		await page.getByText("cannot read that file").waitFor();
		expect(colorsIn(page)).toBe(before);
		await page.context().close();
	}, 20_000);
});

describe("gallery color search", () => {
	const firstCard = (page: Page) => page.locator("[data-color-item]:visible").first().getAttribute("data-color-slug");
	/** The search index arrives after the page, so the count is awaited, not read once. */
	const countSays = (page: Page, pattern: RegExp) => page.locator("[data-colors-count]", { hasText: pattern }).waitFor();

	test("a color puts the closest gradients first, survives reload, and clears", async () => {
		const { page, errors } = await site.open("/cards/");
		const original = await firstCard(page);
		await page.locator("[data-color-picker]").evaluate((input: HTMLInputElement) => {
			input.value = "#dc2626";
			input.dispatchEvent(new Event("change", { bubbles: true }));
		});
		await countSays(page, /closest to #dc2626 first/);
		const red = await firstCard(page);
		expect(red).not.toBe(original);
		await page.reload();
		await countSays(page, /closest to #dc2626 first/);
		expect(await firstCard(page)).toBe(red);
		await page.click("[data-color-clear]");
		expect(await firstCard(page)).toBe(original);
		expect(page.url()).not.toContain("color=");
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("a hex in the search box sorts, and a word still filters", async () => {
		const { page } = await site.open("/cards/");
		await page.fill("[data-colors-inline-search] [data-search-input]", "#dc2626");
		await countSays(page, /Showing (\d+) of \1 gradients, closest to #dc2626 first/);
		await page.fill("[data-colors-inline-search] [data-search-input]", "ocean");
		await countSays(page, /Showing \d+ of \d+ gradients$/);
		await page.context().close();
	}, 20_000);
});

describe("gradient page", () => {
	test("colors copy, similar gradients link on, and a linear gradient opens for editing as it is", async () => {
		const { page, errors } = await site.open("/gradient/flag-colombia/");
		await page.click("[data-detail-color='#003087']");
		await page.getByText("Copied").waitFor();
		expect(await readClipboard(page)).toBe("#003087");
		await page.getByRole("link", { name: "Edit gradient" }).click();
		await page.waitForURL(/\/generator\/gradient\//);
		expect(await page.textContent("[data-builder-code]")).toContain(
			"linear-gradient(180deg, #ffcd00 50%, #003087 50%, #003087 75%, #c8102e 75%)",
		);
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("the shadcn/ui command copies, leads to this gradient, and fits a small screen", async () => {
		const longest = colors.map(({ name }) => name).reduce((a, b) => (b.length > a.length ? b : a));
		for (const name of ["noise-overlay-linen-warm", longest]) {
			const { page, errors } = await site.open(`/gradient/${name}/`, { viewport: { width: 320, height: 800 } });
			const button = page.getByRole("button", { name: "Copy the command for shadcn/ui" });
			await button.click();
			await button.getByText("Copied").waitFor();
			const command = await readClipboard(page);
			expect(command).toBe(`npx shadcn@latest add https://color.xima.work/r/${name}.json`);
			expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

			const { origin } = new URL(page.url());
			const item = await (await page.request.get(origin + new URL(command.split(" ").at(-1)!).pathname)).json();
			expect(Object.keys(item.css)).toEqual([`@utility radial-${name}`]);
			const index = await (await page.request.get(`${origin}/r/registry.json`)).json();
			expect(index.items.some((entry: { name: string }) => entry.name === name)).toBe(true);
			expect(errors).toEqual([]);
			await page.context().close();
		}
	}, 20_000);

	test("suggests six others, never itself, a flag or a see-through one", async () => {
		const { page } = await site.open("/gradient/glow-siri-halo/");
		const links = page.locator("section", { hasText: "Similar gradients" }).locator("li a");
		const names = (await links.allInnerTexts()).map((name) => name.trim());
		expect(new Set(names).size).toBe(6);
		expect(names.some((name) => name === "glow-siri-halo" || /^(flag|transparent)-/.test(name))).toBe(false);
		await page.context().close();
	}, 20_000);
});

describe("search by words", () => {
	test("a color or mood word finds gradients that look like it, best first", async () => {
		const { page } = await site.open("/cards/");
		const input = page.locator("[data-colors-inline-search] [data-search-input]");
		const shown = () => page.locator("[data-color-item]:visible").evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset.colorSlug!));
		const countIs = (pattern: RegExp) => page.locator("[data-colors-count]", { hasText: pattern }).waitFor();

		await input.fill("ocean");
		await countIs(new RegExp(`Showing (?!${colors.length})\\d+ of`));
		const ocean = await shown();
		expect(ocean[0]).toContain("ocean");
		expect(ocean.length).toBeGreaterThan(10);

		await input.fill("siri-halo");
		await countIs(/Showing 1 of/);
		// A typo still works, through fuzzy matching.
		await input.fill("titaniun");
		await countIs(new RegExp(`Showing (?!0|${colors.length})\\d+ of`));
		expect((await shown())[0]).toContain("titanium");

		await input.fill("");
		await countIs(new RegExp(`Showing ${colors.length} of ${colors.length}`));
		expect((await shown())[0]).toBe("glow-titanium-desert");
		await page.context().close();
	}, 20_000);

	test("the header search finds palettes, first when no gradient has that name", async () => {
		const { page, errors } = await site.open("/pantone/");
		await page.click("[data-search-open]");
		const input = page.locator("[data-search-overlay] [data-search-input]");
		const links = page.locator("[data-search-results] a");
		await input.fill("bakery");
		await links.getByText("Bakery morning").waitFor();
		expect(await links.first().getAttribute("href")).toBe("/palettes/bakery-morning/");
		await input.fill("ocean");
		await page.locator("[data-search-results] a[href^='/palettes/']").first().waitFor();
		expect(await links.first().getAttribute("href")).toStartWith("/gradient/");
		await input.fill("zqxzqx");
		await page.getByText("Nothing found").waitFor();
		expect(errors).toEqual([]);
		await page.context().close();
	});

	test("the header search answers color words too", async () => {
		const { page } = await site.open("/mcp/");
		await page.click("[data-search-open]");
		await page.fill("[data-search-overlay] [data-search-input]", "dark green");
		const links = page.locator("[data-search-results] a");
		await links.first().waitFor();
		expect(await links.allTextContents().then((all) => all.join(" "))).toContain("emerald");
		await page.context().close();
	}, 20_000);
});

describe("data files", () => {
	test("pages do not carry the catalog, and search explains a failed load, then recovers", async () => {
		const { page } = await site.open("/mcp/");
		expect(await page.content()).not.toContain("glow-siri-halo");
		await page.route("**/data/catalog.json", (route) => route.abort());
		await page.click("[data-search-open]");
		const input = page.locator("[data-search-overlay] [data-search-input]");
		await input.fill("siri");
		await page.getByText("Search could not load").waitFor();
		await page.unroute("**/data/catalog.json");
		await input.fill("siri-halo");
		await page.locator("[data-search-results] a[href='/gradient/glow-siri-halo/']").waitFor();
		await page.context().close();
	}, 20_000);

	test("copy never claims success without the code", async () => {
		const { page } = await site.open("/");
		await page.route("**/data/snippets.json", (route) => route.abort());
		await page.goto(`${site.url}/collection/mesh/`);
		const button = page.locator("[data-copy-btn]").first();
		await button.click();
		await button.getByText("Try again").waitFor();
		await page.unroute("**/data/snippets.json");
		await button.click();
		await button.getByText("Copied").waitFor();
		expect(await readClipboard(page)).toStartWith("bg-[");
		await page.context().close();
	}, 20_000);
});

describe("llms.txt", () => {
	test("every link opens, and generators open with the colors from the link", async () => {
		const { page } = await site.open("/generator/");
		const { origin } = new URL(page.url());
		const text = await (await page.request.get(`${origin}/llms.txt`)).text();
		const links = [...text.matchAll(/\]\((https:\/\/color\.xima\.work[^)]+)\)/g)].map((match) => new URL(match[1]));
		expect(links.length).toBeGreaterThan(9);
		for (const link of links) {
			const address = `${origin}${link.pathname}${link.search}`;
			expect((await page.request.get(address)).status(), address).toBe(200);
			const colors = link.search.match(/\b[0-9a-f]{6}\b/g);
			if (!colors) continue;
			await page.goto(address);
			const shown = await page.evaluate(
				() => document.body.innerText + [...document.querySelectorAll("input")].map((input) => ` ${input.value}`).join(""),
			);
			// The examples avoid the default colors, or a link that is ignored would pass.
			for (const color of colors) expect(shown.toLowerCase(), address).toContain(`#${color}`);
		}
		await page.context().close();
	}, 30_000);
});

describe("theme generator", () => {
	const backgroundOf = (page: Page, mode: string) =>
		page.locator(`[data-theme-preview=${mode}]`).evaluate((element) => getComputedStyle(element).backgroundColor);

	test("a palette becomes the theme, any of its colors can lead, and one color can replace it", async () => {
		const { page } = await site.open("/palettes/?q=bakery");
		await page.click("[data-palette-name=bakery-morning] a:has-text('Theme')");
		const code = page.locator("[data-theme-code]");
		// The click returns before the new page has run its script.
		await code.getByText("--primary").waitFor();
		expect(await code.textContent()).toContain("--background: #fff8ec;");
		expect(await code.textContent()).toContain("--primary: #a4501f;");
		await page.click("[aria-label='Use #e8a24c as the main color']");
		expect(await code.textContent()).toContain("--primary: #e8a24c;");
		await page.waitForURL("**/?color=e8a24c&colors=3b2314-a4501f-e8a24c-f6d9a8-fff8ec");
		await page.click("[data-theme-palette-remove]");
		expect(await code.textContent()).not.toContain("--background: #fff8ec;");
		await page.waitForURL("**/?color=e8a24c");
		await page.context().close();
	});

	test("corners change in the preview, the code, the starter site and the link", async () => {
		const { page } = await site.open("/generator/theme/?color=0f766e");
		const corner = () => page.locator("[data-theme-preview=light] :text-is('Start free')").evaluate((button) => getComputedStyle(button).borderRadius);
		expect(await corner()).toBe("12px");
		await page.selectOption("[data-theme-radius]", "0");
		expect(await corner()).toBe("0px");
		expect(await page.textContent("[data-theme-code]")).toContain("--radius: 0rem;");
		const button = page.frameLocator("[data-starter-preview]").locator(".hero .button");
		await page.waitForURL("**/?color=0f766e&radius=0");
		await page.reload();
		expect(await corner()).toBe("0px");
		expect(await button.evaluate((element) => getComputedStyle(element).borderRadius)).toBe("0px");
		await page.context().close();
	});

	test("the starter site shows and downloads in the chosen colors and words", async () => {
		const { page, errors } = await site.open("/generator/theme/");
		await page.fill("[data-theme-brand]", "#0f766e");
		await page.fill("[data-starter-field=name]", "Tea & Co");
		await page.fill("[data-starter-field=headline]", "");
		const frame = page.frameLocator("[data-starter-preview]");
		await frame.locator("header strong", { hasText: "Tea & Co" }).waitFor();
		// An empty headline keeps the sample one.
		expect(await frame.locator("h1").textContent()).toBe("Say what you do in one sentence");
		expect(await frame.locator(".hero .button").evaluate((button) => getComputedStyle(button).backgroundColor)).toBe("rgb(15, 118, 110)");

		const download = async () => {
			const [file] = await Promise.all([page.waitForEvent("download"), page.click("[data-starter-download]")]);
			expect(file.suggestedFilename()).toBe("index.html");
			return Bun.file((await file.path())!).text();
		};
		const html = await download();
		expect(html).toContain("--primary: #0f766e;");
		expect(html).toContain("<title>Tea &amp; Co</title>");
		await page.click("[data-starter-shuffle]");
		expect(await download()).not.toBe(html);

		// One look for everyone, whatever the device of the visitor prefers.
		for (const [mode, isLight] of [["light", true], ["dark", false]] as const) {
			await page.selectOption("[data-starter-appearance]", mode);
			const looksLight = () =>
				frame.locator("body").evaluate((body) => Number(getComputedStyle(body).backgroundColor.match(/\d+/)![0]) > 128);
			// The frame reloads a moment after the choice.
			for (let tries = 0; tries < 40 && (await looksLight()) !== isLight; tries++) await page.waitForTimeout(50);
			expect(await looksLight()).toBe(isLight);
		}
		expect(await download()).not.toContain("prefers-color-scheme");
		expect(errors).toEqual([]);
		await page.context().close();
	});

	test("installs in shadcn/ui: a file for your own theme, an address for a ready palette", async () => {
		const { page, errors } = await site.open("/generator/theme/?color=0f766e");
		const command = page.locator("[data-shadcn-command]");
		await command.getByText("./theme.json").waitFor();
		// Right under the previews, before the code.
		const topOf = async (selector: string) => (await page.locator(selector).boundingBox())!.y;
		expect(await topOf("[data-shadcn-command]")).toBeGreaterThan(await topOf("[data-theme-preview=dark]"));
		expect(await topOf("[data-shadcn-command]")).toBeLessThan(await topOf("[data-theme-copy]"));
		// The link button of shadcn/ui is the one text the theme cannot fix by itself.
		const advice = page.locator("[data-shadcn-link]");
		expect(await advice.textContent()).toMatch(/3\.\d\d:1 in the dark theme\. .*text-link/);
		await page.fill("[data-theme-brand]", "#ffffff");
		expect(await advice.isVisible()).toBe(false);
		await page.fill("[data-theme-brand]", "#0f766e");
		await page.selectOption("[data-theme-radius]", "0");
		const [file] = await Promise.all([page.waitForEvent("download"), page.click("[data-shadcn-file]")]);
		expect(file.suggestedFilename()).toBe("theme.json");
		const item = await Bun.file((await file.path())!).json();
		expect(item.cssVars.light).toMatchObject({ primary: "#0f766e", radius: "0rem" });

		await page.goto(new URL("/palettes/?q=bakery", page.url()).href);
		await page.click("[data-palette-name=bakery-morning] a:has-text('Theme')");
		await command.getByText("/r/bakery-morning.json").waitFor();
		expect(await page.locator("[data-shadcn-file]").isVisible()).toBe(false);
		const address = new URL((await command.textContent())!.split(" ").at(-1)!);
		const ready = await (await page.request.get(new URL(address.pathname, page.url()).href)).json();
		// The address gives exactly the theme on the screen.
		expect(await page.textContent("[data-theme-code]")).toContain(`--background: ${ready.cssVars.light.background};`);
		expect(ready.cssVars.light.primary).toBe("#a4501f");
		// Any change makes it your own theme again.
		await page.check("[data-theme-neutral]");
		await command.getByText("./theme.json").waitFor();
		expect(errors).toEqual([]);
		await page.context().close();
	});

	test("a typed color changes both previews and the code, and the link reopens it", async () => {
		const { page, errors } = await site.open("/generator/theme/");
		const before = await backgroundOf(page, "dark");
		await page.fill("[data-theme-brand]", "tomato");
		expect(await page.textContent("[data-theme-code]")).toContain("--primary: #ff6347;");
		expect(await backgroundOf(page, "dark")).not.toBe(before);
		await page.click("[data-theme-share]");
		await page.getByText("Link copied").waitFor();
		await page.goto(await readClipboard(page));
		expect(await page.inputValue("[data-theme-brand]")).toBe("#ff6347");
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("explains a wrong color and a changed dark primary", async () => {
		const { page } = await site.open("/generator/theme/?color=0f172a");
		await page.getByText("#0f172a would disappear on a dark page").waitFor();
		await page.fill("[data-theme-brand]", "nope");
		await page.keyboard.press("Enter");
		await page.getByText("That is not a color yet").waitFor();
		expect(await page.textContent("[data-theme-code]")).toContain("--primary: #0f172a;");
		await page.context().close();
	}, 20_000);

	test("a white brand gets a button people can see", async () => {
		const { page } = await site.open("/generator/theme/?color=ffffff");
		await page.getByText("#ffffff would disappear on a light page").waitFor();
		expect(await page.textContent("[data-theme-token=primary][data-theme-mode=light] [data-token-hex]")).toBe("#121212");
		await page.waitForURL("**/?color=ffffff");
		await page.context().close();
	}, 20_000);

	test("a changed color is not overwritten when the Copied label ends", async () => {
		const { page } = await site.open("/generator/theme/");
		const label = page.locator("[data-theme-token=primary][data-theme-mode=light] [data-token-hex]");
		await label.click();
		await label.getByText("Copied").waitFor();
		await page.fill("[data-theme-brand]", "#2563eb");
		await page.waitForTimeout(1600);
		expect(await label.textContent()).toBe("#2563eb");
		await page.context().close();
	}, 20_000);
});

describe("scale generator", () => {
	test("a color and a name become Tailwind code, and the link reopens both", async () => {
		const { page, errors } = await site.open("/generator/scale/");
		await page.fill("[data-scale-color]", "tomato");
		await page.fill("[data-scale-name]", "Main Red");
		const code = page.locator("[data-scale-code]");
		expect(await code.textContent()).toContain("--color-main-red-400: #ff6347;");
		expect(await page.textContent("[data-scale-note]")).toContain("Your color is 400.");
		await page.click("[data-scale-share]");
		await page.getByText("Link copied").waitFor();
		await page.goto(await readClipboard(page));
		expect(await code.textContent()).toContain("--color-main-red-400: #ff6347;");
		await page.click("[data-scale-format=css]");
		expect(await code.textContent()).toContain("--main-red-400: #ff6347;");
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("copies one step and explains a wrong color", async () => {
		const { page } = await site.open("/generator/scale/?color=2563eb");
		const step = page.locator("[data-scale-step='600']");
		const hex = (await step.locator("[data-step-hex]").textContent()) ?? "";
		await step.click();
		await step.getByText("Copied").waitFor();
		expect(await readClipboard(page)).toBe(hex);
		await page.fill("[data-scale-color]", "nope");
		await page.keyboard.press("Enter");
		await page.getByText("That is not a color yet").waitFor();
		await page.context().close();
	}, 20_000);
});

describe("contrast checker", () => {
	test("a weak pair gets a fix that passes, and the link reopens it", async () => {
		const { page, errors } = await site.open("/generator/contrast/?text=a78bfa&background=ffffff");
		await page.getByText("Too weak for text.").waitFor();
		await page.click("[data-contrast-fix=text]");
		await page.getByText("Good for all text.").waitFor();
		const fixed = await page.inputValue("[data-contrast-input=text]");
		expect(contrastRatio(fixed, "#ffffff")).toBeGreaterThanOrEqual(4.5);
		await page.click("[data-contrast-swap]");
		expect(await page.inputValue("[data-contrast-input=background]")).toBe(fixed);
		await page.click("[data-contrast-share]");
		await page.getByText("Link copied").waitFor();
		await page.goto(await readClipboard(page));
		expect(await page.inputValue("[data-contrast-input=background]")).toBe(fixed);
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("explains a wrong color and keeps the last good pair", async () => {
		const { page } = await site.open("/generator/contrast/?text=000000&background=ffffff");
		await page.getByText("21.00:1").waitFor();
		await page.fill("[data-contrast-input=text]", "nope");
		await page.keyboard.press("Enter");
		await page.getByText("That is not a color yet").waitFor();
		expect(await page.textContent("[data-contrast-ratio]")).toBe("21.00:1");
		await page.fill("[data-contrast-input=text]", "white");
		expect(await page.locator("[data-contrast-error]").isHidden()).toBe(true);
		expect(await page.textContent("[data-contrast-ratio]")).toBe("1.00:1");
		await page.context().close();
	}, 20_000);

	test("judges see-through text by the color people see", async () => {
		const { page } = await site.open("/generator/contrast/?text=000000&background=ffffff");
		await page.fill("[data-contrast-input=text]", "rgb(0 0 0 / 50%)");
		await page.keyboard.press("Enter");
		await page.getByText("people see #808080").waitFor();
		expect(await page.inputValue("[data-contrast-input=text]")).toBe("#808080");
		expect(await page.textContent("[data-contrast-ratio]")).toBe("3.94:1");
		await page.fill("[data-contrast-input=text]", "#000");
		expect(await page.textContent("[data-contrast-note]")).toBe("");

		await page.goto(new URL("/generator/contrast/?text=00000080&background=ffffff", page.url()).toString());
		await page.getByText("people see #7f7f7f").waitFor();
		await page.context().close();
	}, 20_000);
});

describe("gradient generator", () => {
	const imageOf = (page: Page) =>
		page.locator("[data-builder-preview]").evaluate((element) => getComputedStyle(element).backgroundImage);
	const setRange = (page: Page, selector: string, value: number) =>
		page.locator(selector).evaluate((input, next) => {
			(input as HTMLInputElement).value = String(next);
			input.dispatchEvent(new Event("input", { bubbles: true }));
		}, value);

	test("type, angle, blending and stops change the preview and the code", async () => {
		const { page, errors } = await site.open("/generator/gradient/");
		await setRange(page, "[data-builder-slider=angle] input", 90);
		expect(await page.textContent("[data-builder-code]")).toContain("linear-gradient(90deg, ");
		await page.click("[data-builder-type=conic]");
		await setRange(page, "[data-builder-slider=x] input", 20);
		await page.selectOption("[data-builder-space]", "oklch");
		expect(await page.textContent("[data-builder-code]")).toContain("conic-gradient(from 90deg at 20% 50% in oklch, ");
		expect(await imageOf(page)).toStartWith("conic-gradient(");
		await page.click("[data-builder-type=radial]");
		expect(await page.locator("[data-builder-slider=angle]").isVisible()).toBe(false);
		await setRange(page, "[data-builder-stop='1'] [data-stop-position]", 10);
		expect(await page.textContent("[data-builder-code]")).toContain("#ec4899 10%");
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("adds up to 10 and removes down to 2 stops", async () => {
		const { page } = await site.open("/generator/gradient/");
		for (let i = 0; i < 7; i += 1) await page.click("[data-builder-add]");
		expect(await page.textContent("[data-builder-count]")).toBe("10 / 10");
		expect(await page.locator("[data-builder-add]").isDisabled()).toBe(true);
		for (let i = 0; i < 8; i += 1) await page.locator("[data-stop-remove]").first().click();
		expect(await page.textContent("[data-builder-count]")).toBe("2 / 10");
		await page.context().close();
	}, 20_000);

	test("space changes the colors, and the link reopens the result", async () => {
		const { page } = await site.open("/generator/gradient/");
		const before = await imageOf(page);
		await page.keyboard.press("Space");
		const after = await imageOf(page);
		expect(after).not.toBe(before);
		await page.click("[data-builder-share]");
		await page.getByText("Link copied").waitFor();
		await page.goto(await readClipboard(page));
		expect(await imageOf(page)).toBe(after);
		await page.context().close();
	}, 20_000);

	test("opens a palette", async () => {
		const { page } = await site.open("/generator/palette/?colors=111111-ff0000-eeeeee");
		await page.click("[data-palette-gradient]");
		await page.waitForURL(/\/generator\/gradient\//);
		expect(await page.textContent("[data-builder-code]")).toContain("#111111 0%, #ff0000 50%, #eeeeee 100%");
		await page.context().close();
	}, 20_000);
});

describe("mcp page", () => {
	test("copies the commands it shows", async () => {
		const { page } = await site.open("/mcp/");
		const button = page.locator("[data-copy-text]").first();
		await button.click();
		await button.getByText("Copied").waitFor();
		expect(await readClipboard(page)).toBe((await page.locator("[data-mcp-page] pre").first().textContent())!);
		await page.context().close();
	}, 20_000);
});

describe("mesh generator", () => {
	test("the link reopens the same mesh", async () => {
		const { page, errors } = await site.open("/generator/mesh/");
		await page.locator("[data-mesh-preview]").click({ position: { x: 40, y: 40 } });
		await page.click("[data-mesh-randomize]");
		const code = await page.textContent("[data-mesh-code=css]");
		await page.click("[data-mesh-share]");
		await page.getByText("Link copied").waitFor();
		await page.goto(await readClipboard(page));
		expect(await page.textContent("[data-mesh-code=css]")).toBe(code);
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("clicking the canvas adds a point there, clicking a point does not", async () => {
		const { page } = await site.open("/generator/mesh/");
		const canvas = page.locator("[data-mesh-preview]");
		const box = (await canvas.boundingBox())!;
		await canvas.click({ position: { x: box.width * 0.8, y: box.height * 0.1 } });
		expect(await page.textContent("[data-mesh-count]")).toBe("5 / 10");
		expect(await page.textContent("[data-mesh-code=css]")).toContain("circle at 80% 10%");
		await page.locator("[data-point-handle]").first().click();
		expect(await page.textContent("[data-mesh-count]")).toBe("5 / 10");
		await page.context().close();
	}, 20_000);
});

describe("undo in the gradient and mesh generators", () => {
	test("every random gradient and every slide is one step back", async () => {
		const { page, errors } = await site.open("/generator/gradient/");
		const code = () => page.textContent("[data-builder-code]");
		const first = await code();
		expect(await page.locator("[data-undo]").isDisabled()).toBe(true);
		// Faster than the pause that ends a slide.
		await page.keyboard.press("Space");
		const second = await code();
		await page.keyboard.press("Space");
		const third = await code();
		await page.locator("[data-builder-slider=angle] input").evaluate((input: HTMLInputElement) => {
			for (const value of [140, 150, 160]) {
				input.value = String(value);
				input.dispatchEvent(new Event("input", { bubbles: true }));
			}
		});
		expect(await code()).toContain("160deg");
		await page.click("[data-undo]");
		// The slide followed the second random within the same pause, so they may share a step.
		expect([second, third]).toContain(await code());
		while (await page.locator("[data-undo]").isEnabled()) await page.keyboard.press("ControlOrMeta+z");
		expect(await code()).toBe(first);
		await page.keyboard.press("ControlOrMeta+Shift+z");
		expect(await code()).toBe(second);
		await page.click("[data-builder-reverse]");
		expect(await page.locator("[data-redo]").isDisabled()).toBe(true);
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("mesh: a new set of colors and a removed point come back", async () => {
		const { page, errors } = await site.open("/generator/mesh/");
		const code = () => page.textContent("[data-mesh-code=css]");
		const first = await code();
		await page.keyboard.press("Space");
		const second = await code();
		expect(second).not.toBe(first);
		await page.click("[aria-label='Remove point 1']");
		expect(await page.textContent("[data-mesh-count]")).toBe("3 / 10");
		await page.click("[data-undo]");
		expect(await code()).toBe(second);
		expect(await page.textContent("[data-mesh-count]")).toBe("4 / 10");
		await page.click("[data-undo]");
		expect(await code()).toBe(first);
		await page.click("[data-redo]");
		expect(await code()).toBe(second);
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);
});

describe("palette generator", () => {
	const colorsOf = (page: Page) =>
		page.locator("[data-palette-swatch]:not([hidden]) [data-swatch-hex]").allTextContents();

	test("space generates, locks hold, undo and redo restore", async () => {
		const { page, errors } = await site.open("/generator/palette/");
		const before = await colorsOf(page);
		expect(before).toHaveLength(5);
		await page.locator("[data-swatch-lock]").nth(2).click();
		await page.keyboard.press("Space");
		const after = await colorsOf(page);
		expect(after).not.toEqual(before);
		expect(after[2]).toBe(before[2]);
		await page.click("[data-palette-undo]");
		expect(await colorsOf(page)).toEqual(before);
		await page.click("[data-palette-redo]");
		expect(await colorsOf(page)).toEqual(after);
		expect(errors).toEqual([]);
		await page.context().close();
	}, 20_000);

	test("space in a text field types a space", async () => {
		const { page } = await site.open("/generator/palette/");
		const before = await colorsOf(page);
		await page.click("[data-palette-base]");
		await page.keyboard.press("Space");
		expect(await page.inputValue("[data-palette-base]")).toBe(" ");
		expect(await colorsOf(page)).toEqual(before);
		await page.context().close();
	}, 20_000);

	test("starts from a typed color and explains a bad one", async () => {
		const { page } = await site.open("/generator/palette/");
		await page.fill("[data-palette-base]", "nope");
		await page.keyboard.press("Enter");
		expect(await page.locator("[data-palette-base-error]").isVisible()).toBe(true);
		await page.fill("[data-palette-base]", "tomato");
		await page.keyboard.press("Enter");
		expect(await page.locator("[data-palette-base-error]").isVisible()).toBe(false);
		expect(await colorsOf(page)).toContain("#ff6347");
		await page.context().close();
	}, 20_000);

	test("the color a palette started from leads its theme, also after a reload and from Favorites", async () => {
		const { page, errors } = await site.open("/generator/palette/");
		const themePrimary = async () => {
			await page.click("[data-palette-theme]");
			await page.waitForURL("**/generator/theme/**");
			const code = page.locator("[data-theme-code]");
			await code.getByText("--primary").waitFor();
			return (await code.textContent())!.match(/--primary: (#\w+)/)![1];
		};
		for (const brand of ["#0f766e", "#ff5a1f"]) {
			await page.goto(`${site.url}/generator/palette/`);
			await page.fill("[data-palette-base]", brand);
			await page.keyboard.press("Enter");
			// New colors around a locked one keep it in the lead.
			await page.locator("body").press("Space");
			await page.reload();
			expect(await colorsOf(page)).toContain(brand);
			await page.click("[data-palette-save]");
			expect(await themePrimary()).toBe(brand);
			await page.goto(`${site.url}/favorites/`);
			await page.locator("[data-saved-palettes-list] a").first().click();
			await page.waitForURL("**/generator/palette/**");
			expect(await themePrimary()).toBe(brand);
		}
		await page.goto(`${site.url}/pantone/`);
		await page.click("#y2023 a:has-text('Palette')");
		await page.waitForURL("**/generator/palette/**");
		expect(await themePrimary()).toBe("#bb2649");
		expect(errors).toEqual([]);
		await page.context().close();
	}, 30_000);

	test("locks choose the main color of a theme when no color started the palette", async () => {
		const { page } = await site.open("/generator/palette/?colors=111111-2a9d8f-e63946-eeeeee");
		const lead = async () => new URL((await page.getAttribute("[data-palette-theme]", "href"))!, site.url).searchParams.get("color");
		const lock = (index: number) => page.locator("[data-swatch-lock]").nth(index).click();
		expect(await lead()).toBeNull();
		await lock(3);
		expect(await lead()).toBeNull();
		await lock(1);
		expect(await lead()).toBe("2a9d8f");
		await lock(2);
		expect(await lead()).toBe("e63946");
		// Pasting a palette forgets the color before it.
		await page.fill("[data-palette-base]", "#7c3aed");
		await page.keyboard.press("Enter");
		expect(await lead()).toBe("7c3aed");
		await page.fill("[data-palette-base]", "tomato, navy");
		await page.keyboard.press("Enter");
		expect(await lead()).toBeNull();
		await page.context().close();
	}, 20_000);

	test("a whole palette can be pasted or typed", async () => {
		const { page } = await site.open("/generator/palette/");
		const paste = (selector: string, text: string) =>
			page.locator(selector).evaluate((element, value) => {
				const clipboardData = new DataTransfer();
				clipboardData.setData("text/plain", value);
				// Firefox ignores clipboardData in the constructor.
				const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
				Object.defineProperty(event, "clipboardData", { value: clipboardData });
				element.dispatchEvent(event);
			}, text);
		await paste("body", "https://coolors.co/264653-2a9d8f-e9c46a");
		expect(await colorsOf(page)).toEqual(["#264653", "#2a9d8f", "#e9c46a"]);
		await page.fill("[data-palette-base]", "tomato, navy");
		await page.keyboard.press("Enter");
		expect(await colorsOf(page)).toEqual(["#ff6347", "#000080"]);
		await paste("[data-palette-base]", Array.from({ length: 12 }, (_, index) => `#0000${(index + 10).toString(16).padStart(2, "0")}`).join("\n"));
		expect(await colorsOf(page)).toHaveLength(10);
		expect(await page.textContent("[data-palette-base-error]")).toContain("There were 12 colors");
		await page.click("[data-palette-undo]");
		expect(await colorsOf(page)).toEqual(["#ff6347", "#000080"]);
		await page.context().close();
	}, 20_000);

	test("a shared link reopens the same palette, and junk falls back to the default", async () => {
		const { page } = await site.open("/generator/palette/?colors=111111-ff0000-eeeeee");
		expect(await colorsOf(page)).toEqual(["#111111", "#ff0000", "#eeeeee"]);
		await page.click("[data-palette-share]");
		await page.getByText("Link copied").waitFor();
		const link = await readClipboard(page);
		await page.goto(link);
		expect(await colorsOf(page)).toEqual(["#111111", "#ff0000", "#eeeeee"]);
		await page.goto(`${site.url}/generator/palette/?colors=<script>`);
		expect(await colorsOf(page)).toHaveLength(5);
		await page.context().close();
	}, 20_000);

	test("adds up to 10, removes down to 2, exports scales", async () => {
		const { page } = await site.open("/generator/palette/");
		for (let i = 0; i < 5; i += 1) await page.click("[data-palette-add]");
		expect(await colorsOf(page)).toHaveLength(10);
		expect(await page.locator("[data-palette-add]").isDisabled()).toBe(true);
		for (let i = 0; i < 8; i += 1) await page.locator("[data-swatch-remove]").first().click();
		expect(await colorsOf(page)).toHaveLength(2);
		expect(await page.locator("[data-swatch-remove]").first().isDisabled()).toBe(true);
		await page.click("[data-export-format=tailwind]");
		await page.check("[data-export-scales]");
		await page.click("[data-export-copy]");
		await page.locator("[data-export-copy-label]", { hasText: "Copied" }).waitFor();
		const code = await readClipboard(page);
		expect(code).toStartWith("@theme {");
		expect(code.match(/--color-palette-/g)).toHaveLength(22);

		await page.click("[data-export-format=prompt]");
		expect(await page.textContent("[data-export-code]")).toContain(`palette for my site: ${(await colorsOf(page)).join(", ")}.`);
		expect(await page.locator("[data-export-scales]").isDisabled()).toBe(true);
		await page.context().close();
	}, 30_000);

	test("hands its colors to the mesh generator", async () => {
		const { page } = await site.open("/generator/palette/?colors=111111-ff0000-eeeeee");
		await page.click("[data-palette-mesh]");
		await page.waitForURL(/\/generator\/mesh\//);
		expect(await page.textContent("[data-mesh-count]")).toBe("3 / 10");
		await page.context().close();
	}, 20_000);
});
