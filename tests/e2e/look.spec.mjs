/**
 * @file    tests/e2e/look.spec.mjs
 * @brief   Lumière de la salle mesurée sur le rendu réel : le dîner est plus sombre et plus contrasté que le
 *          déjeuner, les allées restent dans la pénombre ; le budget d'ombres est appliqué.
 * @author  Wassim Hajji — Rendu
 * @date    2026-12-22
 * @role    Garde-fou contre une salle « éclairée au néon » : avant le réglage, le soir n'était qu'un midi
 *          assombri (10 % les plus sombres à 33 contre 59). Mesures relatives, valables en WebGPU
 *          matériel comme sur l'adaptateur logiciel de la CI (qualité basse, sans occlusion).
 */

import { expect, test } from '@playwright/test';

const VIEW = { pos: [-2.2, 1.6, -0.6], target: [-1.0, 0.85, -4.2] };

/** Luminance moyenne et 10e centile (0–255) du canvas seul, interface masquée. */
async function measure(page, time) {
  await page.evaluate((t) => window.__rxr.booking.setSlot({ date: '2026-12-26', time: t }), time);
  await page.evaluate(({ pos, target }) => window.__rxr.visit.walkMode.lookFrom(pos, target), VIEW);
  await page.waitForFunction((t) => window.__rxr.booking.light() === (t === '13:00' ? 1 : 0), time);
  await page.waitForTimeout(800);
  const png = await page.screenshot();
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
    return {
      mean: values.reduce((sum, v) => sum + v, 0) / values.length,
      p10: values[Math.floor(values.length * 0.1)],
    };
  }, png.toString('base64'));
}

test('le dîner est plus sombre et plus contrasté que le déjeuner, à la même place', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/?demo&debug&slot=2026-12-26T20:30');
  await page.waitForFunction(() => window.__rxr?.life?.crowd?.stats().diners > 0);
  await page.locator('.welcome-silent').click();
  await page.addStyleTag({
    content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}',
  });

  const dinner = await measure(page, '20:30');
  const lunch = await measure(page, '13:00');
  test.info().annotations.push({ type: 'luminance', description: JSON.stringify({ dinner, lunch }) });

  // Avant le réglage : 0,70 et 0,56 (le test échouait) ; après : 0,53 et 0,30.
  expect(dinner.mean).toBeLessThan(lunch.mean * 0.62);
  expect(dinner.p10, 'les allées du soir restent dans la pénombre').toBeLessThan(lunch.p10 * 0.45);
});

test("les petits objets ne portent plus d'ombre et la qualité est choisie", async ({ page }) => {
  await page.goto('/?demo&debug');
  await page.waitForFunction(() => window.__rxr?.look?.quality().casters !== null);
  const quality = await page.evaluate(() => window.__rxr.look.quality());
  expect(quality.casters.pruned).toBeGreaterThan(200);
  expect(['high', 'low']).toContain(quality.mode);
});
