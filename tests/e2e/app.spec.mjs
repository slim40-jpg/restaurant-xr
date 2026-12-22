/**
 * @file    tests/e2e/app.spec.mjs
 * @brief   Parcours réels dans le navigateur : démarrage, salle vivante, réservation, multi-onglets.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Mode invité (`?demo`) : aucun backend requis. `?debug` expose `window.__rxr` pour lire
 *          l'état de la scène ; jamais présent sans ce paramètre (vérifié ici aussi).
 */

import { expect, test } from '@playwright/test';

const APP = '/?demo&debug';

/** Samedi soir fixe (comme scripts/capture-app.mjs) : la salle ne dépend pas de l'heure du test. */
const SATURDAY_EVENING = '&slot=2026-12-26T20:30';

/**
 * Ouvre l'application et collecte les erreurs de la page.
 * @param {import('@playwright/test').Page} page Onglet.
 * @param {string} [query=''] Paramètres ajoutés à l'adresse (créneau imposé, par exemple).
 * @returns {Promise<string[]>} Erreurs (tableau rempli au fil de l'eau).
 */
async function openApp(page, query = '') {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  await page.goto(APP + query);
  await page.waitForFunction(() => window.__rxr?.life?.crowd?.stats().diners > 0);
  // Carte d'accueil : on entre sans le son (pas de sortie audio en CI).
  await page.locator('.welcome-silent').click();
  return errors;
}

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    if (!sessionStorage.getItem('rxr-e2e')) {
      localStorage.clear();
      sessionStorage.setItem('rxr-e2e', '1');
    }
  });
});

test('démarre sans erreur et la salle est vivante', async ({ page }) => {
  const errors = await openApp(page, SATURDAY_EVENING);
  await page.waitForTimeout(3000); // quelques secondes de simulation : serveurs en marche, vapeur
  const stats = await page.evaluate(() => window.__rxr.life.crowd.stats());
  expect(stats.diners).toBeGreaterThanOrEqual(20);
  expect(stats.staff).toBeGreaterThanOrEqual(10);
  await expect(page.locator('#ambience')).toContainText('convives');
  await expect(page.locator('#session-chip')).toContainText('Invité');
  expect(errors).toEqual([]);
});

test('le moteur de rendu annonce son backend', async ({ page }) => {
  await openApp(page);
  const backend = await page.evaluate(() =>
    window.__rxr.renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2'
  );
  test.info().annotations.push({ type: 'backend', description: backend });
  await expect(page.getByText(/WebGPU|WebGL/).last()).toBeVisible();
});

test('réserver une table libre : fiche, toast, convives et persistance', async ({ page }) => {
  await openApp(page);
  const free = await page.evaluate(() => {
    const table = window.__rxr.tablesGroup.children.find((t) => t.userData.status === 'available');
    window.__rxr.tableCard.open(table.userData);
    return table.userData.id;
  });
  await page.locator('.tcard-reserve').click();
  await expect(page.locator('.toast')).toContainText(`Table ${free} réservée`);
  const status = () =>
    page.evaluate(
      (id) => window.__rxr.tablesGroup.children.find((t) => t.userData.id === id).userData.status,
      free
    );
  expect(await status()).toBe('reserved');

  await page.reload();
  await page.waitForFunction(() => window.__rxr?.tablesGroup);
  await expect.poll(status).toBe('reserved');
});

test('une réservation apparaît dans un autre onglet sans recharger', async ({ context }) => {
  const tabA = await context.newPage();
  const tabB = await context.newPage();
  await openApp(tabA);
  await openApp(tabB);
  const id = await tabA.evaluate(() => {
    const table = window.__rxr.tablesGroup.children.find((t) => t.userData.status === 'available');
    window.__rxr.tableCard.open(table.userData);
    return table.userData.id;
  });
  await tabA.locator('.tcard-reserve').click();
  await expect
    .poll(() =>
      tabB.evaluate(
        (t) => window.__rxr.tablesGroup.children.find((c) => c.userData.id === t).userData.status,
        id
      )
    )
    .toBe('reserved');
});

test('table occupée : son planning propose l’heure libre suivante, puis la réservation', async ({ page }) => {
  const errors = await openApp(page);
  const id = await page.evaluate(() => {
    const table = window.__rxr.tablesGroup.children.find((t) => t.userData.status === 'occupied');
    window.__rxr.tableCard.open(table.userData);
    return table.userData.id;
  });
  await expect(page.locator('.tday')).toBeVisible();
  const reserve = page.locator('.tcard-reserve');
  await expect(reserve).toContainText('Libre à');
  const time = (await reserve.textContent())
    .match(/(\d{2})h(\d{2})/)
    .slice(1)
    .join(':');
  await reserve.click(); // pas de réservation : la salle passe à l'heure libre
  await expect(page.locator('.slot-time')).toHaveValue(time);
  await expect(reserve).toHaveText('Réserver cette table');
  await reserve.click();
  await expect(page.locator('.toast', { hasText: `Table ${id} réservée` })).toBeVisible();
  await page.locator('.bconf-close').click();
  await page.evaluate((tableId) => {
    const table = window.__rxr.tablesGroup.children.find((t) => t.userData.id === tableId);
    window.__rxr.tableCard.open(table.userData);
  }, id);
  await expect(page.locator('.tday-ranges')).toContainText('Votre réservation');
  await expect(reserve).toContainText('Votre réservation');
  expect(errors).toEqual([]);
});

test('le point d’accroche de test n’existe pas sans ?debug', async ({ page }) => {
  await page.goto('/?demo');
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => typeof window.__rxr)).toBe('undefined');
});

test('les boutons d’entrée VR et AR sont présents', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('#VRButton')).toBeAttached();
  await expect(page.locator('#ARButton')).toBeAttached();
});

test('visite à pied uniquement : plus de mode orbite, le clavier fait avancer', async ({ page }) => {
  const errors = await openApp(page);
  await expect(page.getByRole('button', { name: 'Orbite' })).toHaveCount(0);
  await expect(page.locator('#nav-hint')).toContainText('Glissez');
  // La première image compile les shaders (plusieurs secondes en CI) : on garde la touche
  // enfoncée et on attend que le visiteur ait avancé, au lieu de deviner la fin du chargement.
  const before = await page.evaluate(() => window.__rxr.visit.walkMode.position().z);
  await page.keyboard.down('KeyW');
  await expect
    .poll(() => page.evaluate(() => window.__rxr.visit.walkMode.position().z), { timeout: 30_000 })
    .toBeLessThan(before - 0.8);
  await page.keyboard.up('KeyW');
  expect(errors).toEqual([]);
});

test('la porte d’entrée s’ouvre quand on s’en approche', async ({ page }) => {
  await openApp(page);
  expect(await page.evaluate(() => window.__rxr.life.doors.openness('entrance'))).toBeLessThan(0.1);
  await page.evaluate(() => window.__rxr.visit.walkMode.place({ x: 7, z: 8.2, yaw: 0 }));
  await expect
    .poll(() => page.evaluate(() => window.__rxr.life.doors.openness('entrance')), { timeout: 30_000 })
    .toBeGreaterThan(0.8);
});

test('s’asseoir à une table libre, changer de chaise, réserver depuis la place', async ({ page }) => {
  const errors = await openApp(page);
  const id = await page.evaluate(() => {
    const table = window.__rxr.tablesGroup.children.find(
      (t) => t.userData.status === 'available' && t.userData.capacity >= 2
    );
    window.__rxr.tableCard.open(table.userData);
    return table.userData.id;
  });
  await page.locator('.tcard-try').click();
  await expect(page.locator('.seat-hud')).toBeVisible();
  await expect(page.locator('.seat-hud h2')).toContainText(id);
  await expect(page.locator('.seat-hud [role="meter"]')).toHaveAttribute('aria-valuenow', /\d+/);
  await expect(page.locator('#panel')).toBeHidden();
  const chair = await page.locator('.seat-sub').textContent();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.seat-sub')).not.toHaveText(chair ?? '');
  await page.locator('.seat-hud [data-act="reserve"]').click();
  await expect(page.locator('.toast')).toContainText(`Table ${id} réservée`);
  await expect(page.locator('.seat-hud [data-act="reserve"]')).toHaveText('Déjà réservée');
  await page.locator('.seat-hud [data-act="leave"]').click();
  await expect(page.locator('.seat-hud')).toBeHidden();
  expect(await page.evaluate(() => window.__rxr.visit.walkMode.isEnabled())).toBe(true);
  expect(errors).toEqual([]);
});

test('choisir son créneau : la salle et la lumière suivent, réserver, agenda, annuler', async ({ page }) => {
  const errors = await openApp(page);
  const dates = page.locator('.slot-date option');
  await page.locator('.slot-date').selectOption(await dates.nth(2).getAttribute('value'));
  await page.locator('.slot-time').selectOption('12:30');
  await expect(page.locator('.slot-mood')).toContainText('Déjeuner');
  await expect.poll(() => page.evaluate(() => window.__rxr.booking.light()), { timeout: 20_000 }).toBe(1);

  await page.locator('.slot-time').selectOption('21:00');
  await expect(page.locator('.slot-mood')).toContainText('Dîner');
  await expect.poll(() => page.evaluate(() => window.__rxr.booking.light()), { timeout: 20_000 }).toBe(0);

  const id = await page.evaluate(() => {
    const table = window.__rxr.tablesGroup.children.find(
      (t) => t.userData.status === 'available' && t.userData.capacity >= 2
    );
    window.__rxr.tableCard.open(table.userData);
    return table.userData.id;
  });
  await expect(page.locator('.tcard-when')).toContainText('à 21h00');
  await page.locator('.tcard-reserve').click();
  await expect(page.locator('.bconf')).toBeVisible();
  await expect(page.locator('.bconf-when')).toContainText(`Table ${id}`);
  await expect(page.locator('.bconf-when')).toContainText('21h00');

  const download = page.waitForEvent('download');
  await page.locator('.bconf-ics').click();
  expect((await download).suggestedFilename()).toBe(`reservation-${id}.ics`);

  await page.locator('.bconf-cancel').click();
  await expect(page.locator('.bconf')).toBeHidden();
  await expect(page.locator('.toast').last()).toContainText('annulée');
  const status = await page.evaluate(
    (t) => window.__rxr.tablesGroup.children.find((c) => c.userData.id === t).userData.status,
    id
  );
  expect(status).not.toBe('reserved');
  expect(errors).toEqual([]);
});
