import { chromium } from 'playwright-core';
const E='/Users/samgold/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const N=600,W=4;
const b=await chromium.launch({executablePath:E});
await Promise.all([...Array(W)].map(async(_,w)=>{
  const p=await b.newPage({viewport:{width:1920,height:1080}});
  await p.goto('file://'+process.cwd()+'/index.html');await p.waitForFunction('window.READY');await p.evaluate('document.fonts.ready');
  for(let f=w;f<N;f+=W){await p.evaluate(t=>R(t),f/30);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await p.screenshot({path:`frames/f_${String(f).padStart(4,'0')}.jpg`,type:'jpeg',quality:93});}
}));
await b.close();
