/**
 * @file    tests/unit/showcase.test.mjs
 * @brief   Travelling, arrivée et visite guidée : courbes, trajets sans collision, table finale.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Les trajets de caméra sont échantillonnés tous les 5 cm de temps et confrontés aux murs,
 *          haies, colonnes et lampes suspendues : une pose mal placée casse le test, pas la démo.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ARRIVAL_END, ENTRY_KEYS, STREET_DRIFT } from '../../src/app/arrival.mjs';
import { TOUR_HUB, TOUR_STOPS, pickTourTable, tableView } from '../../src/app/tour-route.mjs';
import { ZONES } from '../../src/config/constants.mjs';
import { createGlide, easeInOut, legTrack, sampleTrack } from '../../src/interaction/camera-glide.mjs';
import { XR_UNAVAILABLE, dressXrEntry } from '../../src/ui/declutter.mjs';
import { TABLE_CATALOGUE } from '../../src/world/layout.mjs';
import { buildObstacles, insideShape } from '../../src/world/people/nav-obstacles.mjs';
import { WALK_COLLIDERS, surfaceHeightAt } from '../../src/world/walkable.mjs';

const EYE_MARGIN = 0.15;
const WALKER = 0.25;
const PENDANT_ZONES = [ZONES.CENTER, ZONES.BANQUETTE, ZONES.BAR];
const pendants = TABLE_CATALOGUE.filter((t) => PENDANT_ZONES.includes(t.zone));

/** Collisions d'un point de caméra : volumes de marche (3D) et lampes au-dessus des tables. */
function hits([x, y, z]) {
  const found = WALK_COLLIDERS.filter(
    (c) =>
      x > c.minX - EYE_MARGIN &&
      x < c.maxX + EYE_MARGIN &&
      z > c.minZ - EYE_MARGIN &&
      z < c.maxZ + EYE_MARGIN &&
      y > c.minY &&
      y < c.maxY + EYE_MARGIN
  ).map((c) => c.kind);
  for (const t of pendants) if (y > 2 && Math.hypot(x - t.x, z - t.z) < 0.45) found.push(`lampe ${t.id}`);
  return found;
}

/** Échantillonne une piste et renvoie les collisions trouvées, avec l'instant. */
function trackCollisions(keys) {
  const out = [];
  for (let t = 0; t <= keys.at(-1).t; t += 0.05) {
    const { pos } = sampleTrack(keys, t);
    const found = hits(pos);
    if (found.length) out.push(`${t.toFixed(2)} s (${pos.map((v) => v.toFixed(2))}) : ${found.join(', ')}`);
  }
  return out;
}

/** Une pose debout doit être sur le sol praticable et hors de tout obstacle. */
function standingProblems({ pos: [x, , z] }) {
  if (surfaceHeightAt(x, z) === null) return ['hors sol'];
  return buildObstacles()
    .filter((shape) => insideShape(shape, x, z, WALKER))
    .map((s) => s.id ?? s.type);
}

test('courbe : extrémités exactes, clés traversées, pause entre deux clés égales', () => {
  const keys = [
    { t: 0, pos: [0, 0, 0], look: [0, 0, -1] },
    { t: 1, pos: [1, 0, 0], look: [1, 0, -1] },
    { t: 2, pos: [1, 0, 0], look: [1, 0, -1] },
    { t: 3, pos: [2, 0, 1], look: [2, 0, 0] },
  ];
  assert.deepEqual(sampleTrack(keys, -1).pos, [0, 0, 0]);
  assert.deepEqual(sampleTrack(keys, 9).pos, [2, 0, 1]);
  assert.deepEqual(sampleTrack(keys, 1).pos, [1, 0, 0]);
  assert.ok(Math.abs(sampleTrack(keys, 1.5).pos[0] - 1) < 0.05, 'immobile pendant la pause');
  assert.equal(easeInOut(0), 0);
  assert.equal(easeInOut(1), 1);
  assert.ok(Math.abs(easeInOut(0.5) - 0.5) < 1e-9);
});

test('trajet : arc au-dessus des convives sur les longues distances seulement', () => {
  const far = legTrack({ pos: [0, 1.65, 0], look: [0, 1, -1] }, { pos: [6, 1.65, 0], look: [6, 1, -1] });
  const near = legTrack({ pos: [0, 1.65, 0], look: [0, 1, -1] }, { pos: [1, 1.65, 0], look: [1, 1, -1] });
  assert.equal(far[1].pos[1], 1.9);
  assert.equal(near[1].pos[1], 1.65);
  assert.ok(near.at(-1).t >= 1.6, 'durée minimale');
});

test('travelling : rend la main une fois, « Passer » saute à la fin, coupe franche sans durée', () => {
  const camera = {
    position: {
      set(...v) {
        this.v = v;
      },
    },
    lookAt() {},
  };
  const glide = createGlide({ camera });
  let done = 0;
  const keys = [
    { t: 0, pos: [0, 0, 0], look: [0, 0, -1] },
    { t: 1, pos: [3, 0, 0], look: [3, 0, -1] },
  ];
  glide.play(keys, { onDone: () => (done += 1) });
  for (let i = 0; i < 30; i += 1) glide.update(0.05);
  assert.equal(done, 1);
  assert.deepEqual(camera.position.v, [3, 0, 0]);
  assert.equal(glide.active(), false);

  glide.play(keys, { onDone: () => (done += 1) });
  glide.finish();
  glide.finish();
  assert.equal(done, 2);

  glide.play([{ t: 0, pos: [5, 1, 5], look: [0, 1, 0] }], { onDone: () => (done += 1) });
  assert.equal(done, 3);
  assert.deepEqual(camera.position.v, [5, 1, 5]);

  glide.play(keys, { loop: true });
  for (let i = 0; i < 100; i += 1) assert.equal(glide.update(0.05), true);
});

test('arrivée : portillon, porte, aucun mur ni haie traversé, pose finale praticable', () => {
  for (const start of [STREET_DRIFT[0], STREET_DRIFT[1]]) {
    assert.deepEqual(trackCollisions([{ t: 0, ...start }, ...ENTRY_KEYS]), []);
  }
  assert.deepEqual(trackCollisions(STREET_DRIFT), []);
  assert.deepEqual(standingProblems(ARRIVAL_END), []);
});

test('visite : chaque étape et chaque table finale possible, sans collision ni pose dans un meuble', () => {
  const route = [ARRIVAL_END, ...TOUR_STOPS];
  for (let i = 1; i < route.length; i += 1) {
    assert.deepEqual(standingProblems(route[i]), [], route[i].title);
    assert.deepEqual(trackCollisions(legTrack(route[i - 1], route[i])), [], route[i].title);
  }
  const hub = { pos: [...TOUR_HUB], look: [0, 1, 0] };
  assert.deepEqual(trackCollisions(legTrack(TOUR_STOPS.at(-1), hub)), []);
  for (const table of TABLE_CATALOGUE.filter((t) => t.zone !== ZONES.TERRACE)) {
    const view = tableView(table);
    assert.deepEqual(standingProblems(view), [], table.id);
    assert.deepEqual(trackCollisions(legTrack(hub, view)), [], table.id);
  }
});

test('table finale : libre, à l’intérieur, assez grande ; rien si tout est pris', () => {
  const tables = TABLE_CATALOGUE.map((t) => ({ ...t }));
  const pick = pickTourTable(tables, 2);
  assert.ok(pick);
  assert.equal(pick.status, 'available');
  assert.notEqual(pick.zone, ZONES.TERRACE);
  assert.ok(pick.capacity >= 2);
  assert.equal(pickTourTable(tables, 8), null, 'aucune table de 8 libre en salle');
  assert.equal(
    pickTourTable(
      tables.map((t) => ({ ...t, status: t.zone === ZONES.TERRACE ? 'available' : 'occupied' })),
      2
    ),
    null
  );
});

test('boutons XR : masqués quand le navigateur ne sert pas l’immersion', () => {
  const button = (text) => ({ textContent: text, dataset: {}, classList: { add() {} } });
  assert.equal(dressXrEntry(button('VR NOT SUPPORTED')).dataset.xr, 'off');
  assert.equal(dressXrEntry(button('WEBXR NOT AVAILABLE')).dataset.xr, 'off');
  assert.equal(dressXrEntry(button('ENTER VR')).dataset.xr, 'on');
  assert.ok(XR_UNAVAILABLE.test('AR NOT SUPPORTED'));
});
