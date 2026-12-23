import { existsSync } from "node:fs";
import path from "node:path";
import { chromium, firefox, webkit, type Browser, type BrowserContextOptions, type Page } from "playwright-core";

const dist = path.resolve(import.meta.dir, "../../dist");

export interface Site {
	url: string;
	browser: Browser;
	/** Opens a page and collects uncaught errors into `errors`. */
	open(route: string, options?: BrowserContextOptions): Promise<{ page: Page; errors: string[] }>;
	close(): Promise<void>;
}

/**
 * Serves the built `dist/` folder and drives it with the locally installed Chrome. Start it once: Bun runs
 * all test files in one process, and closing one Chrome there takes a second one down with it.
 */
export async function startSite(): Promise<Site> {
	if (!existsSync(path.join(dist, "index.html"))) {
		throw new Error("dist/ is missing. Run `bun run build` before `bun run test:e2e`.");
	}

	const server = Bun.serve({
		port: 0,
		async fetch(request) {
			const { pathname } = new URL(request.url);
			const route = decodeURIComponent(pathname);
			const file = Bun.file(path.join(dist, route.endsWith("/") ? `${route}index.html` : route));
			if (await file.exists()) return new Response(file);
			const notFound = Bun.file(path.join(dist, "404.html"));
			return new Response((await notFound.exists()) ? notFound : "Not found", { status: 404 });
		},
	});
	// E2E_BROWSER=webkit or firefox needs `bunx playwright-core install webkit firefox` once.
	const name = process.env.E2E_BROWSER ?? "chrome";
	const browser = name === "chrome" ? await chromium.launch({ channel: "chrome" }) : await { webkit, firefox }[name]!.launch();
	const url = `http://localhost:${server.port}`;

	return {
		url,
		browser,
		async open(route, options) {
			const context = await browser.newContext({
				viewport: { width: 1280, height: 900 },
				// Only Chrome asks before a page reads the clipboard.
				...(name === "chrome" && { permissions: ["clipboard-read", "clipboard-write"] }),
				...options,
			});
			if (name === "webkit") {
				// Safari never lets a script read the clipboard, so remember what it agreed to write.
				await context.addInitScript(() => {
					const write = navigator.clipboard.writeText.bind(navigator.clipboard);
					navigator.clipboard.writeText = async (text) => {
						await write(text);
						(window as { copied?: string }).copied = text;
					};
				});
			}
			const page = await context.newPage();
			const errors: string[] = [];
			page.on("pageerror", (error) => errors.push(error.message));
			// The GitHub stars badge is the only external request; keep tests offline.
			await page.route(
				(target) => target.origin !== url,
				(request) => request.fulfill({ json: { stargazers_count: 0 } }),
			);
			await page.goto(url + route);
			return { page, errors };
		},
		async close() {
			await browser.close();
			server.stop(true);
		},
	};
}

export function readClipboard(page: Page): Promise<string> {
	return page.evaluate(() => (window as { copied?: string }).copied ?? navigator.clipboard.readText());
}
