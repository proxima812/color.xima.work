import { chromium } from 'playwright-core';
const [,, url, out, w='1920', h='1080', full='0'] = process.argv;
const b = await chromium.launch({executablePath:'/Users/samgold/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell'}); const p = await b.newPage({viewport:{width:+w,height:+h}});
await p.goto(url); await p.waitForTimeout(500); await p.screenshot({path:out, fullPage: full==='1'}); await b.close();
