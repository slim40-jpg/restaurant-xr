// Capture headless de tools/preview.html (WebGL / SwiftShader). Usage : node scripts/shoot.mjs vue1 vue2 …
import { chromium } from '@playwright/test';
import { createAppServer } from '../server.mjs';
import process from 'node:process';

const views = process.argv.slice(2);
const out = process.env.SHOT_DIR ?? 'test-results/shots';
const server = createAppServer({ log: false }).listen(8123);
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
page.on('console', (m) => m.type() === 'error' && console.log('[console]', m.text()));
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
for (const view of views) {
  await page.goto(`http://localhost:8123/tools/preview.html?view=${view}&hud=0&frames=2`);
  await page.waitForFunction(() => (window.__previewFrames ?? 0) >= 2, null, { timeout: 180000 });
  console.log(view, JSON.stringify(await page.evaluate(() => window.__crowdStats)));
  await page.screenshot({ path: `${out}/${view}.png` });
}
await browser.close();
server.close();
