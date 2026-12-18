/**
 * @file    tests/e2e/pwa.spec.mjs
 * @brief   PWA et sécurité dans un vrai navigateur : manifeste, service worker, hors-ligne, en-têtes.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Prouve l'installabilité et le fonctionnement sans réseau (pré-cache généré), et que les
 *          en-têtes de sécurité du serveur atteignent bien le navigateur.
 */

import { expect, test } from '@playwright/test';

test('le manifeste est valide et ses icônes existent', async ({ page, request }) => {
  await page.goto('/?demo');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get(href)).json();
  expect(manifest.name).toBeTruthy();
  expect(manifest.start_url).toBeTruthy();
  expect(manifest.display).toBe('standalone');
  const sizes = manifest.icons.map((icon) => icon.sizes);
  expect(sizes).toContain('192x192');
  expect(sizes).toContain('512x512');
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
});

test('le service worker pré-cache l’application et elle démarre hors-ligne', async ({ page, context }) => {
  await page.goto('/?demo');
  const cached = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const deadline = Date.now() + 30_000;
    let count = 0;
    while (Date.now() < deadline) {
      const names = await caches.keys();
      count = names.length ? (await (await caches.open(names[0])).keys()).length : 0;
      if (count > 80) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return count;
  });
  expect(cached).toBeGreaterThan(80);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#app canvas')).toBeAttached();
  await context.setOffline(false);
});

test('le serveur envoie les en-têtes de sécurité', async ({ request }) => {
  const response = await request.get('/index.html');
  const headers = response.headers();
  expect(headers['content-security-policy']).toContain("default-src 'self'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-frame-options']).toBe('DENY');
  expect((await request.get('/secret.txt')).status()).toBe(403);
});
