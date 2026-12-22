/**
 * @file    tests/e2e/audio-mix.spec.mjs
 * @brief   Mixage mesuré à la sortie de l'écouteur : la musique passe au-dessus de la salle, rien ne
 *          sature, le grave ne domine pas.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-22
 * @role    « Le son n'est pas clair » devient un chiffre : RMS, crête et énergie par bande, assis à
 *          une table un samedi soir, avec puis sans musique. Échoue sur l'ancien mixage (66 % de
 *          l'énergie sous 250 Hz, musique noyée dans le grondement de la rue).
 */

import { expect, test } from '@playwright/test';

const SATURDAY_EVENING = '/?demo&debug&slot=2026-12-26T20:30';
const EDGES = [0, 250, 1000, 3000, 6000, 24000];

/** Mesure la sortie (après le limiteur) pendant `seconds` : niveaux en dBFS, bandes en % d'énergie. */
function measure(page, seconds) {
  return page.evaluate(
    async ({ seconds, edges }) => {
      const listener = window.__rxr.camera.children.find((c) => c.type === 'AudioListener');
      const ctx = listener.context;
      if (!window.__mixTap) {
        const analyser = Object.assign(ctx.createAnalyser(), { fftSize: 4096, smoothingTimeConstant: 0 });
        const sink = ctx.createGain();
        sink.gain.value = 0;
        (listener.filter ?? listener.gain).connect(analyser);
        analyser.connect(sink).connect(ctx.destination);
        window.__mixTap = analyser;
      }
      const tap = window.__mixTap;
      const time = new Float32Array(tap.fftSize);
      const freq = new Float32Array(tap.frequencyBinCount);
      const energy = new Array(edges.length - 1).fill(0);
      let [sum, count, peak, clipped] = [0, 0, 0, 0];
      const end = performance.now() + seconds * 1000;
      while (performance.now() < end) {
        tap.getFloatTimeDomainData(time);
        for (const v of time) {
          sum += v * v;
          count += 1;
          peak = Math.max(peak, Math.abs(v));
          if (Math.abs(v) > 0.99) clipped += 1;
        }
        tap.getFloatFrequencyData(freq);
        freq.forEach((db, i) => {
          const f = (i * ctx.sampleRate) / tap.fftSize;
          const band = edges.findIndex((edge, b) => f >= edge && f < edges[b + 1]);
          if (band >= 0) energy[band] += 10 ** (db / 10);
        });
        await new Promise((resolve) => setTimeout(resolve, 45));
      }
      const total = energy.reduce((s, e) => s + e, 0);
      return {
        rmsDb: 10 * Math.log10(sum / count + 1e-18),
        peakDb: 20 * Math.log10(peak + 1e-9),
        clipped,
        bands: energy.map((e) => (100 * e) / total),
      };
    },
    { seconds, edges: EDGES }
  );
}

/**
 * Écart minimal musique / salle (dB) : place au centre, et place la plus exposée (porte de la cuisine).
 * Le soir, trio de jazz ; au déjeuner, guitare calme.
 */
const CASES = [
  ['T13', '20:30', 'night', 4],
  ['T11', '20:30', 'night', 1],
  ['T13', '12:30', 'day', 4],
];

for (const [seat, time, style, margin] of CASES) {
  test(`mixage clair à ${seat}, ${time} : musique au-dessus de la salle, aucune saturation`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto(SATURDAY_EVENING.replace('20:30', time));
    await page.waitForFunction(() => window.__rxr?.life?.crowd?.stats().diners > 0);
    await page.locator('[data-sound="1"]').click();
    await page.waitForTimeout(1500);
    const running = await page.evaluate(
      () => window.__rxr.camera.children.find((c) => c.type === 'AudioListener')?.context.state === 'running'
    );
    test.skip(!running, 'Aucune sortie audio dans ce navigateur (machine sans carte son).');
    await expect.poll(() => page.evaluate(() => window.__rxr.life.musicStyle())).toBe(style);

    // Assis à la table, comme avant de réserver : elle est libre, sa propre conversation se tait.
    await page.evaluate((id) => {
      const table = window.__rxr.tablesGroup.children.find((c) => c.userData.id === id).userData;
      window.__rxr.visit.trySeat(table);
      let root = window.__rxr.tablesGroup;
      while (root.parent) root = root.parent;
      root.traverse((o) => {
        if (o.panner && o.loop && Math.hypot(o.position.x - table.x, o.position.z - table.z) < 0.3) {
          o.gain.disconnect(o.listener.getInput());
        }
      });
    }, seat);
    await page.waitForTimeout(2000);

    const full = await measure(page, 12);
    await page.locator('.ambience-music').click();
    await page.waitForTimeout(1500);
    const room = await measure(page, 8);
    const music = 10 * Math.log10(10 ** (full.rmsDb / 10) - 10 ** (room.rmsDb / 10));
    const report = JSON.stringify({ full, room, music });
    test.info().annotations.push({ type: 'mixage', description: report });

    expect(full.clipped, report).toBe(0);
    expect(full.peakDb, report).toBeLessThan(-1);
    expect(music - room.rmsDb, `musique au-dessus de la salle (dB) ${report}`).toBeGreaterThan(margin);
    expect(full.bands[0], `part du grave < 250 Hz (%) ${report}`).toBeLessThan(30);
    expect(full.bands[2], `présence 1–3 kHz (%) ${report}`).toBeGreaterThan(12);
  });
}

test('la musique suit l’heure choisie : guitare calme à midi, jazz le soir', async ({ page }) => {
  await page.goto(SATURDAY_EVENING.replace('20:30', '12:30'));
  await page.waitForFunction(() => window.__rxr?.life?.crowd?.stats().diners > 0);
  await page.locator('[data-sound="1"]').click();
  await expect.poll(() => page.evaluate(() => window.__rxr.life.musicStyle())).toBe('day');
  await page.locator('.slot-time').selectOption('21:00');
  await expect
    .poll(() => page.evaluate(() => window.__rxr.life.musicStyle()), { timeout: 20_000 })
    .toBe('night');
});
