/**
 * @file    tests/e2e/xr.spec.mjs
 * @brief   Sessions immersives réelles dans un casque émulé (IWER, Meta Quest 3) : VR et gâchette.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-19
 * @role    IWER (Immersive Web Emulation Runtime, Meta, MIT) remplace `navigator.xr` avant le
 *          chargement de la page : l'application suit exactement son chemin « casque » (backend
 *          WebGL2 faute de XRGPUBinding, session, manettes, sélection, haptique). Ce n'est pas un
 *          casque réel : l'affichage, le suivi et les performances restent à vérifier sur matériel.
 */

import { createRequire } from 'node:module';
import process from 'node:process';

import { expect, test } from '@playwright/test';

const require = createRequire(import.meta.url);
const APP = '/?demo&debug';
/** Pendant une session immersive, `requestAnimationFrame` de la fenêtre s'arrête : on sonde à intervalle. */
const POLL = { polling: 100 };

// En CI (GitHub Actions), aucun GPU : le backend WebGL2 du casque émulé tourne sur le processeur et
// la page se fige (clic jamais terminé). Ces parcours se lancent en local : `npm run test:e2e`.
test.skip(Boolean(process.env.CI), 'Casque émulé : exige un GPU, lancé en local uniquement.');

test.beforeEach(async ({ context }) => {
  await context.addInitScript({ path: require.resolve('iwer/build/iwer.min.js') });
  await context.addInitScript(() => {
    const device = new globalThis.IWER.XRDevice(globalThis.IWER.metaQuest3);
    device.installRuntime({ forceInstall: true });
    window.__iwer = device;
    if (!sessionStorage.getItem('rxr-e2e')) {
      localStorage.clear();
      sessionStorage.setItem('rxr-e2e', '1');
    }
  });
});

/**
 * Ouvre l'application dans le casque émulé et collecte les erreurs.
 * @param {import('@playwright/test').Page} page Onglet.
 * @returns {Promise<string[]>} Erreurs (rempli au fil de l'eau).
 */
async function openInHeadset(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  await page.goto(APP);
  await page.waitForFunction(() => window.__rxr?.life?.crowd?.stats().diners > 0);
  await page.locator('.welcome-silent').click();
  await page.waitForFunction(() => window.__rxr.renderer.hasInitialized());
  // IWER émule l'affichage dans le framebuffer par défaut (`XRWebGLLayer.framebuffer === null`),
  // ce qu'un casque réel ne fait jamais ; le cache de draw buffers de Three.js (WeakMap) refuse
  // cette clé `null`. On le remplace par une Map, pour l'émulateur seulement.
  await page.evaluate(() => (window.__rxr.renderer.backend.state.currentDrawbuffers = new Map()));
  return errors;
}

/** Entre en VR par le bouton de la page et attend la première image présentée. */
async function enterVR(page) {
  // Le bouton ne devient actif qu'après `isSessionSupported` : son libellé le signale.
  await expect(page.locator('#VRButton')).toHaveText('ENTER VR');
  await page.locator('#VRButton').click();
  await page.waitForFunction(() => window.__rxr.renderer.xr.isPresenting, null, POLL);
  // Apparition devant la porte : appliquée à la première image de la boucle XR.
  await page.waitForFunction(() => window.__rxr.renderer.xr.getCamera().position.z > 9, null, POLL);
}

test('casque sans XRGPUBinding : même renderer, backend WebGL2 choisi et affiché', async ({ page }) => {
  const errors = await openInHeadset(page);
  await page.waitForTimeout(2000); // flammes (GLSL) et vapeur (calcul) compilées et animées
  expect(await page.evaluate(() => window.__rxr.renderer.backend.isWebGLBackend)).toBe(true);
  await expect(page.locator('#backend-badge')).toContainText('WebGL2 · casque XR');
  await expect(page.locator('#VRButton')).toHaveText('ENTER VR');
  expect(errors).toEqual([]);
});

test('VR : session, deux manettes, apparition devant la porte, sortie', async ({ page }) => {
  const errors = await openInHeadset(page);
  await enterVR(page);
  const state = await page.evaluate(() => {
    const { renderer } = window.__rxr;
    const camera = renderer.xr.getCamera();
    const session = renderer.xr.getSession();
    return {
      blend: session.environmentBlendMode,
      features: [...session.enabledFeatures],
      inputs: session.inputSources.length,
      views: renderer.xr.getCamera().cameras.length,
      head: [camera.position.x, camera.position.z],
    };
  });
  expect(state.blend).toBe('opaque');
  expect(state.features).toEqual(expect.arrayContaining(['local-floor', 'hand-tracking']));
  expect(state.features).not.toContain('webgpu');
  expect(state.inputs).toBe(2);
  expect(state.views).toBe(2); // rendu stéréo
  expect(state.head[0]).toBeCloseTo(6.6, 0);
  expect(state.head[1]).toBeCloseTo(9.6, 0);

  await page.evaluate(() => window.__rxr.renderer.xr.getSession().end());
  await page.waitForFunction(() => !window.__rxr.renderer.xr.isPresenting, null, POLL);
  expect(errors).toEqual([]);
});

test('VR : viser une table libre et presser la gâchette la réserve', async ({ page }) => {
  const errors = await openInHeadset(page);
  await enterVR(page);
  const id = await page.evaluate(() => {
    const { tablesGroup, renderer } = window.__rxr;
    const camera = renderer.xr.getCamera();
    const device = window.__iwer;
    const table = tablesGroup.children.find((t) => t.userData.status === 'available');
    const Vector3 = camera.position.constructor;
    const target = table.getWorldPosition(new Vector3()).setY(0.76);
    // Repère du casque → monde : décalage mesuré sur la tête (seule une translation est appliquée).
    const offset = camera.position
      .clone()
      .sub(new Vector3(device.position.x, device.position.y, device.position.z));
    const hand = target.clone().add(new Vector3(0.9, 0.45, 0.9));
    const look = new camera.matrix.constructor().lookAt(hand, target, new Vector3(0, 1, 0));
    const turn = new camera.quaternion.constructor().setFromRotationMatrix(look);
    const local = hand.sub(offset);
    device.controllers.right.position.set(local.x, local.y, local.z);
    device.controllers.right.quaternion.set(turn.x, turn.y, turn.z, turn.w);
    return table.userData.id;
  });
  await page.waitForTimeout(500); // quelques images : la table passe en survol
  await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('trigger', 1));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('trigger', 0));

  await expect(page.locator('.toast', { hasText: `Table ${id} réservée` })).toBeVisible();
  const status = await page.evaluate(
    (tableId) => window.__rxr.tablesGroup.children.find((t) => t.userData.id === tableId).userData.status,
    id
  );
  expect(status).toBe('reserved');
  expect(errors).toEqual([]);
});

// AR non testé ici : IWER exige son module d'environnement synthétique (@iwer/sem) pour émuler hit-test.
