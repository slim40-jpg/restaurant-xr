/**
 * @file    tests/e2e/arrival.spec.mjs
 * @brief   Arrivée cinématique, bouton « Passer », visite guidée jusqu'à une table, écran épuré.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    La configuration générale coupe les animations (reducedMotion) ; ce fichier les rétablit
 *          pour l'arrivée et la visite, puis vérifie la variante « moins d'animations ».
 */

import { expect, test } from '@playwright/test';

const APP = '/?demo&debug&slot=2026-12-26T20:30';

/**
 * Ouvre l'application et collecte les erreurs.
 * @param {import('@playwright/test').Page} page Onglet.
 * @returns {Promise<string[]>} Erreurs relevées au fil de l'eau.
 */
async function openApp(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto(APP);
  await page.waitForFunction(() => window.__rxr?.life?.crowd?.stats().diners > 0);
  return errors;
}

const camera = (page) => page.evaluate(() => window.__rxr.camera.position.toArray());
const walking = (page) => page.evaluate(() => window.__rxr.visit.walkMode.isEnabled());

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    if (!sessionStorage.getItem('rxr-e2e')) {
      localStorage.clear();
      sessionStorage.setItem('rxr-e2e', '1');
    }
  });
});

test.describe('avec animations', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('l’entrée traverse la rue, le jardin et la porte, puis rend la main dans la salle', async ({
    page,
  }) => {
    const errors = await openApp(page);
    // Derrière la carte d'accueil : plan large depuis le trottoir d'en face, marche coupée.
    expect((await camera(page))[2]).toBeGreaterThan(20);
    expect(await walking(page)).toBe(false);

    // Ouverture maximale de la porte, relevée à chaque image : un sondage espacé la manquerait.
    await page.evaluate(() => {
      window.__door = 0;
      const sample = () => {
        window.__door = Math.max(window.__door, window.__rxr.life.doors.openness('entrance'));
        requestAnimationFrame(sample);
      };
      sample();
    });
    await page.locator('.welcome-silent').click();
    await expect(page.locator('.cinema')).toBeVisible();
    await expect(page.locator('.cinema-when')).toContainText('20h30');
    await expect(page.locator('#panel')).toBeHidden();
    await expect(page.locator('.cinema')).toBeHidden({ timeout: 40_000 });
    expect(await page.evaluate(() => window.__door)).toBeGreaterThan(0.8);
    await expect(page.locator('.tour-invite')).toBeVisible();
    expect(await walking(page)).toBe(true);
    const [x, , z] = await camera(page);
    expect(Math.hypot(x - 6.3, z - 4.6)).toBeLessThan(0.3);
    expect(errors).toEqual([]);
  });

  test('Échap passe l’entrée : le visiteur est aussitôt dans la salle', async ({ page }) => {
    await openApp(page);
    await page.locator('.welcome-silent').click();
    await expect(page.locator('.cinema')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.cinema')).toBeHidden();
    expect(await walking(page)).toBe(true);
    const [x, , z] = await camera(page);
    expect(Math.hypot(x - 6.3, z - 4.6)).toBeLessThan(0.3);
  });

  test('visite guidée : six étapes au clavier, puis s’asseoir à une table libre', async ({ page }) => {
    const errors = await openApp(page);
    await page.locator('.welcome-silent').click();
    await page.locator('.cinema-skip').click();
    await page.locator('.tour-invite [data-invite="go"]').click();

    await expect(page.locator('.tour-title')).toHaveText('L’accueil');
    await expect(page.locator('body')).toHaveClass(/is-touring/);
    expect(await walking(page)).toBe(false);
    const titles = [];
    for (let i = 0; i < 5; i += 1) {
      const before = await page.locator('.tour-title').textContent();
      await page.keyboard.press('ArrowRight');
      await expect(page.locator('.tour-title')).not.toHaveText(before ?? '');
      titles.push(await page.locator('.tour-title').textContent());
    }
    expect(titles.at(-1)).toMatch(/^Votre table · T\d{2}$/);
    const id = titles.at(-1).slice(-3);
    const status = await page.evaluate(
      (t) => window.__rxr.tablesGroup.children.find((c) => c.userData.id === t).userData.status,
      id
    );
    expect(status).toBe('available');

    await page.locator('.tour [data-act="seat"]').click();
    await expect(page.locator('.tour')).toBeHidden();
    await expect(page.locator('.seat-hud h2')).toContainText(id);
    await expect(page.locator('body')).not.toHaveClass(/is-touring/);
    expect(errors).toEqual([]);
  });
});

test('moins d’animations : pas de travelling, visite en coupes franches, aide qui s’efface', async ({
  page,
}) => {
  await openApp(page);
  await page.locator('.welcome-silent').click();
  await expect(page.locator('.cinema')).toBeHidden();
  expect(await walking(page)).toBe(true);
  expect((await camera(page))[2]).toBeCloseTo(12.6, 0);

  await page.locator('.tour-launch').click();
  await expect(page.locator('.tour-title')).toHaveText('L’accueil');
  await page.keyboard.press('Escape');
  await expect(page.locator('.tour')).toBeHidden();
  expect(await walking(page)).toBe(true);

  // Effacée par le premier pas (1,5 s après), pas par le minuteur de 12 s.
  await expect(page.locator('#nav-hint')).not.toHaveClass(/is-faded/);
  await page.keyboard.down('KeyW');
  await expect(page.locator('#nav-hint')).toHaveClass(/is-faded/, { timeout: 4_000 });
  await page.keyboard.up('KeyW');
});

test('écran épuré : filtres repliés sous le créneau, boutons XR masqués s’ils ne servent pas', async ({
  page,
}) => {
  await openApp(page);
  await page.locator('.welcome-silent').click();
  const fold = page.locator('.pref-fold');
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.slot-time')).toBeVisible();
  await expect(page.locator('.pref-panel fieldset').first()).toBeHidden();
  await fold.click();
  await expect(page.locator('.pref-panel fieldset').first()).toBeVisible();
  await page.reload();
  await page.waitForFunction(() => window.__rxr?.tablesGroup);
  await expect(page.locator('.pref-fold')).toHaveAttribute('aria-expanded', 'true');

  for (const id of ['#VRButton', '#ARButton']) {
    const button = page.locator(id);
    await expect(button).toHaveAttribute('data-xr', /on|off/);
    await expect(button).not.toHaveText('');
    const off = /NOT SUPPORTED|NOT ALLOWED/.test((await button.textContent()) ?? '');
    if (off) await expect(button).toBeHidden();
    else await expect(button).toBeVisible();
  }
});
