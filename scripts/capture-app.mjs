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
  cuisine: { pos: [3.2, 1.65, -4.6], target: [3.6, 1.3, -8.0], door: 'kitchen' },
  trottoir: { pos: [7.2, 1.65, 12.6], target: [7.0, 1.6, 7.0] },
  // Première table libre de deux places au centre de la salle, au créneau choisi.
  assis: { seat: 'auto' },
  // Même salle, même créneau du samedi, mais à midi : lumière du jour par la verrière.
  midi: { pos: [-2.2, 1.6, 6.5], target: [-8, 1.3, -1], slot: '13:00' },
  soir: { pos: [-2.2, 1.6, 6.5], target: [-8, 1.3, -1] },
  // Plan de salle vu du dessus, statut de chaque table au même samedi soir.
  plan: { plan: true },
};
/** Créneau fixe (samedi soir) : les captures ne dépendent pas de l'heure à laquelle on les prend. */
const SLOT = { date: '2026-12-26', time: '20:30' };

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(VIEWS);
const server = createAppServer({ log: false }).listen(PORT);
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
page.on('pageerror', (error) => console.log('[pageerror]', error.message));

await page.goto(`http://localhost:${PORT}/?demo&debug&slot=${SLOT.date}T${SLOT.time}`);
await page.locator('.welcome-silent').click();
await page.waitForFunction(() => window.__rxr?.life?.crowd?.stats().diners > 0, null, { timeout: 60_000 });
await page.waitForTimeout(6000); // serveurs en route, vapeur montée
for (const name of names) {
  const view = VIEWS[name];
  if (!view) continue;
  await page.evaluate(
    ({ slot, base }) => window.__rxr.booking.setSlot({ date: base.date, time: slot ?? base.time }),
    { slot: view.slot, base: SLOT }
  );
  await page.evaluate(({ pos, target, seat, door, plan }) => {
    const { visit, life } = window.__rxr;
    window.__rxr.plan.close();
    visit.seatPreview.leave();
    if (plan) return window.__rxr.plan.open();
    const free = (t) => t.userData.status === 'available' && t.userData.capacity === 2;
    const auto = () =>
      window.__rxr.tablesGroup.children
        .filter(free)
        .sort((a, b) => a.position.length() - b.position.length())[0].userData.id;
    if (seat) visit.seatPreview.enter(seat === 'auto' ? auto() : seat);
    else visit.walkMode.lookFrom(pos, target);
    if (door)
      life.doors.toggle(
        life.doors.meshes.find((m) => m.userData.doorPivot.userData.door.id === door).userData.doorPivot
      );
  }, view);
  await page.waitForTimeout(view.seat || view.door || view.slot || view.plan ? 2600 : 1500);
  await page.screenshot({ path: `${OUT}/app-${name}.png` });
  console.log(
    `${OUT}/app-${name}.png`,
    JSON.stringify(await page.evaluate(() => window.__rxr.life.crowd.stats()))
  );
}
await browser.close();
server.close();
