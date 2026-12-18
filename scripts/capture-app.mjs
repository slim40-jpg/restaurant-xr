/**
 * @file    scripts/capture-app.mjs
 * @brief   Captures de l'application réelle (WebGPU, shaders WGSL, particules compute) pour la doc.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    `node scripts/capture-app.mjs [vue …]` → docs/img/app-<vue>.png. Mode invité + ?debug :
 *          la caméra est placée via window.__rxr après quelques secondes de vie de la salle.
 *          Nécessite Chrome installé (adaptateur WebGPU matériel).
 */

import process from 'node:process';

import { chromium } from '@playwright/test';

import { createAppServer } from '../server.mjs';

const PORT = 8131;
const OUT = process.env.SHOT_DIR ?? 'docs/img';
const VIEWS = {
  salle: { pos: [0, 1.95, 6.2], target: [0, 1.2, 0] },
  accueil: { pos: [6.3, 1.7, 10.4], target: [6.0, 1.2, 6.4] },
  tablee: { pos: [-2.2, 1.6, -0.6], target: [-1.0, 0.85, -4.2] },
  bar: { pos: [2.6, 1.7, 1.6], target: [0.2, 1.1, -2.6] },
  ardoise: { pos: [6.75, 1.6, 6.2], target: [5.7, 1.45, 5.3] },
};

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(VIEWS);
const server = createAppServer({ log: false }).listen(PORT);
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (error) => console.log('[pageerror]', error.message));

await page.goto(`http://localhost:${PORT}/?demo&debug`);
await page.waitForFunction(() => window.__rxr?.life?.crowd?.stats().diners > 0, null, { timeout: 60_000 });
await page.waitForTimeout(6000); // serveurs en route, vapeur montée
for (const name of names) {
  const view = VIEWS[name];
  if (!view) continue;
  await page.evaluate(({ pos, target }) => {
    window.__rxr.camera.position.set(...pos);
    window.__rxr.controls.target.set(...target);
    window.__rxr.controls.update();
  }, view);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/app-${name}.png` });
  console.log(
    `${OUT}/app-${name}.png`,
    JSON.stringify(await page.evaluate(() => window.__rxr.life.crowd.stats()))
  );
}
await browser.close();
server.close();
