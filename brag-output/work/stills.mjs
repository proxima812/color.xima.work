import { chromium } from 'playwright-core';
const E='/Users/samgold/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const ts=process.argv.slice(2).map(Number);
const b=await chromium.launch({executablePath:E});const p=await b.newPage({viewport:{width:1920,height:1080}});
p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('file://'+process.cwd()+'/index.html');await p.waitForFunction('window.READY');await p.evaluate('document.fonts.ready');
for(const t of ts){await p.evaluate(t=>R(t),t);await p.waitForTimeout(60);await p.screenshot({path:`st_${t}.jpg`,quality:80,type:'jpeg'});}
await b.close();
