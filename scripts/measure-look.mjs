/**
 * @file    scripts/measure-look.mjs
 * @brief   Mesure du rendu réel : luminance de quatre vues au dîner et au déjeuner, cadence, qualité retenue.
 * @author  Wassim Hajji — Rendu
 * @date    2026-12-22
 * @role    `node scripts/measure-look.mjs [--out dir] [--query "&quality=high"]` : chiffres pour régler
 *          la lumière (render/daylight.mjs) sans se fier à l'œil seul. L'interface est masquée,
 *          seul le canvas est mesuré. Nécessite Chrome installé (adaptateur WebGPU matériel).
 */

import fs from 'node:fs';
import process from 'node:process';

import { chromium } from '@playwright/test';

import { createAppServer } from '../server.mjs';

const PORT = 8137;
const arg = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index > 0 ? process.argv[index + 1] : fallback;
};
const OUT = arg('--out', null);
const QUERY = arg('--query', '');
const VIEWS = {
  salle: { pos: [0, 1.95, 6.2], target: [0, 1.2, 0] },
  tablee: { pos: [-2.2, 1.6, -0.6], target: [-1.0, 0.85, -4.2] },
  bar: { pos: [2.6, 1.7, 1.6], target: [0.2, 1.1, -2.6] },
  baie: { pos: [-2.2, 1.6, 6.5], target: [-8, 1.3, -1] },
};

/** Statistiques de luminance (Rec. 709, 0–255) d'une capture PNG, décodée par le navigateur. */
function luminance(page, png) {
  return page.evaluate(async (b64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${b64}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), {
      width: image.width,
      height: image.height,
    });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const values = new Float32Array(data.length / 4);
    for (let i = 0; i < values.length; i += 1)
      values[i] = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2];
    values.sort();
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    const at = (q) => Math.round(values[Math.floor(q * (values.length - 1))]);
    return { mean: Math.round(mean), p10: at(0.1), p50: at(0.5), p90: at(0.9) };
  }, png.toString('base64'));
}

const server = createAppServer({ log: false }).listen(PORT);
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
await page.goto(`http://localhost:${PORT}/?demo&debug&slot=2026-12-26T20:30${QUERY}`);
await page.locator('.welcome-silent').click();
await page.waitForFunction(() => window.__rxr?.life?.crowd?.stats().diners > 0, null, { timeout: 60_000 });
await page.addStyleTag({
  content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}',
});
await page.waitForTimeout(4000);

const rows = [];
for (const time of ['20:30', '13:00']) {
  await page.evaluate((t) => window.__rxr.booking.setSlot({ date: '2026-12-26', time: t }), time);
  await page.waitForTimeout(2200);
  for (const [name, view] of Object.entries(VIEWS)) {
    await page.evaluate(({ pos, target }) => window.__rxr.visit.walkMode.lookFrom(pos, target), view);
    await page.waitForTimeout(1200);
    const png = await page.screenshot();
    if (OUT) fs.writeFileSync(`${OUT}/${name}-${time.replace(':', '')}.png`, png);
    rows.push({ view: name, time, ...(await luminance(page, png)) });
  }
}
await page.evaluate((t) => window.__rxr.booking.setSlot({ date: '2026-12-26', time: t }), '20:30');
await page.evaluate(({ pos, target }) => window.__rxr.visit.walkMode.lookFrom(pos, target), VIEWS.salle);
await page.waitForTimeout(2000);
const fps = await page.evaluate(
  () =>
    new Promise((resolve) => {
      let frames = 0;
      const start = performance.now();
      const step = () => {
        frames += 1;
        if (performance.now() - start < 4000) requestAnimationFrame(step);
        else resolve(frames / 4);
      };
      requestAnimationFrame(step);
    })
);
console.table(rows);
console.log(`cadence (salle, 20 h 30) : ${fps.toFixed(1)} images/s`);
console.log('qualité :', JSON.stringify(await page.evaluate(() => window.__rxr.look.quality())));
await browser.close();
server.close();
