/**
 * @file    tests/e2e/plan.spec.mjs
 * @brief   Plan de salle vu du dessus : statuts fidèles à la scène, fiche en un clic, retour exact à la
 *          vue d'avant, recoloration en direct quand le créneau change.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-22
 * @role    Le plan est un écran de démonstration : il doit dire vrai (même statut que la table 3D)
 *          et rendre la main proprement (caméra, brouillard, essai de place intacts).
 */

import { expect, test } from '@playwright/test';

const SATURDAY = 'slot=2026-12-26T20:30';
const TUESDAY_LUNCH = { date: '2026-12-29', time: '12:00' };

async function openApp(page, query) {
  await page.goto(`/?demo&debug&${query}`);
  await page.waitForFunction(() => window.__rxr?.life?.crowd?.stats().diners > 0);
  await page.locator('.welcome-silent').click();
}

const statuses = (page) =>
  page.evaluate(() =>
    Object.fromEntries(window.__rxr.tablesGroup.children.map((c) => [c.userData.id, c.userData.status]))
  );

const legendCount = (page, status) =>
  page
    .locator(`.plan-key[data-status="${status}"] b`)
    .textContent()
    .then((text) => Number(text));

test('?plan ouvre la salle vue du dessus, chaque étiquette au statut de sa table', async ({ page }) => {
  await openApp(page, `plan&${SATURDAY}`);
  await expect(page.locator('.plan-view')).toBeVisible();
  await expect(page.locator('.plan-slot')).toContainText('20h30');

  const expected = await statuses(page);
  const labels = page.locator('.plan-table');
  await expect(labels).toHaveCount(Object.keys(expected).length);
  for (const [id, status] of Object.entries(expected)) {
    await expect(page.locator(`.plan-table[data-id="${id}"]`)).toHaveClass(new RegExp(`is-${status}`));
  }
  const keys = ['available', 'occupied', 'reserved'];
  const counted = (await Promise.all(keys.map((k) => legendCount(page, k)))).reduce((a, b) => a + b, 0);
  const notUnavailable = Object.values(expected).filter((s) => s !== 'unavailable').length;
  expect(counted).toBe(notUnavailable);

  const view = await page.evaluate(() => {
    const { camera } = window.__rxr;
    const forward = camera.getWorldDirection(camera.position.clone());
    return { y: camera.position.y, down: forward.y };
  });
  expect(view.y).toBeGreaterThan(50);
  expect(view.down).toBeLessThan(-0.99);
});

test('une étiquette ouvre la fiche ; Échap ferme la fiche, puis le plan, et rend la vue d’avant', async ({
  page,
}) => {
  await openApp(page, SATURDAY);
  const before = await page.evaluate(() => ({
    position: window.__rxr.camera.position.toArray(),
    fov: window.__rxr.camera.fov,
  }));

  await page.locator('.plan-toggle').click();
  await expect(page.locator('.plan-view')).toBeVisible();
  await page.locator('.plan-table[data-id="T13"]').click();
  await expect(page.locator('.tcard')).toBeVisible();
  await expect(page.locator('.tcard-title')).toContainText('T13');

  await page.keyboard.press('Escape');
  await expect(page.locator('.tcard')).toBeHidden();
  await expect(page.locator('.plan-view')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.locator('.plan-view')).toBeHidden();
  const after = await page.evaluate(() => ({
    position: window.__rxr.camera.position.toArray(),
    fov: window.__rxr.camera.fov,
    fogFar: window.__rxr.tablesGroup.parent.parent.fog?.far,
  }));
  after.position.forEach((v, i) => expect(v).toBeCloseTo(before.position[i], 1));
  expect(after.fov).toBe(before.fov);
  expect(after.fogFar).toBeLessThan(1000);

  await page.keyboard.press('p');
  await expect(page.locator('.plan-view')).toBeVisible();
  await page.keyboard.press('p');
  await expect(page.locator('.plan-view')).toBeHidden();
});

test('changer de créneau, plan ouvert, recolore la salle en direct', async ({ page }) => {
  await openApp(page, `plan&${SATURDAY}`);
  const saturdayFree = await legendCount(page, 'available');
  await page.evaluate((slot) => window.__rxr.booking.setSlot(slot), TUESDAY_LUNCH);
  await expect.poll(() => legendCount(page, 'available')).toBeGreaterThan(saturdayFree);
  await expect(page.locator('.plan-slot')).toContainText('12h00');

  const expected = await statuses(page);
  for (const [id, status] of Object.entries(expected)) {
    await expect(page.locator(`.plan-table[data-id="${id}"]`)).toHaveClass(new RegExp(`is-${status}`));
  }
});
