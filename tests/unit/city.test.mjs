/**
 * @file    tests/unit/city.test.mjs
 * @brief   La ville autour du restaurant : rien ne mord sur la salle, la terrasse ni la chaussée,
 *          réverbères sur les trottoirs, voitures sur leurs voies, ciel dans la portée de la caméra.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Sans navigateur : le plan de la ville est de la donnée pure ; la construction est lancée
 *          sur un DOM factice pour compter les appels de dessin.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFakeDom } from './helpers/fake-dom.mjs';

installFakeDom();

const { FAR } = await import('../../src/config/constants.mjs');
const { ROOM_ANCHORS, ROOM_LAYOUT } = await import('../../src/world/layout.mjs');
const { cityBuildings, createCity, lampPositions, STREETS } = await import('../../src/world/city.mjs');
const { CARS, carPose, LANES } = await import('../../src/world/city-traffic.mjs');
const { SKY_RADIUS } = await import('../../src/world/sky.mjs');

const DEPTH = 10;
const rect = ([minX, maxX, minZ, maxZ]) => ({ minX, maxX, minZ, maxZ });
const overlaps = (a, b) => a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
const inside = ([x, z], r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;

/** Emprise au sol d'un immeuble : façade sur la rue, corps qui recule de 10 m. */
function footprint(b) {
  const back = b.facing > 0 ? [b.x - DEPTH, b.x] : [b.x, b.x + DEPTH];
  const backZ = b.facing > 0 ? [b.z - DEPTH, b.z] : [b.z, b.z + DEPTH];
  return b.axis === 'z'
    ? rect([...back, b.z - b.width / 2, b.z + b.width / 2])
    : rect([b.x - b.width / 2, b.x + b.width / 2, ...backZ]);
}

const hall = rect([
  -ROOM_LAYOUT.WIDTH / 2,
  ROOM_LAYOUT.WIDTH / 2,
  -ROOM_LAYOUT.DEPTH / 2,
  ROOM_LAYOUT.DEPTH / 2,
]);
const garden = (({ minX, maxX, minZ, maxZ }) => ({ minX, maxX, minZ, maxZ }))(ROOM_ANCHORS.garden);
const roads = STREETS.roads.map(rect);
const sidewalks = STREETS.sidewalks.map(rect);

describe('plan de la ville', () => {
  const buildings = cityBuildings();

  it('aucun immeuble ne mord sur la salle, la terrasse, une chaussée ou un trottoir', () => {
    assert.ok(buildings.length >= 16, `${buildings.length} immeubles`);
    for (const b of buildings) {
      const f = footprint(b);
      assert.ok(!overlaps(f, hall), `${b.row} ${b.x},${b.z} dans la salle`);
      assert.ok(!overlaps(f, garden), `${b.row} ${b.x},${b.z} sur la terrasse`);
      for (const strip of [...roads, ...sidewalks])
        assert.ok(!overlaps(f, strip), `${b.row} ${b.x},${b.z} sur la rue`);
    }
  });

  it('chaussées et trottoirs ne se chevauchent pas', () => {
    const strips = [...roads, ...sidewalks];
    strips.forEach((a, i) => strips.slice(i + 1).forEach((b) => assert.ok(!overlaps(a, b), 'chevauchement')));
  });

  it('chaque réverbère est sur un trottoir, jamais sur la chaussée', () => {
    for (const point of lampPositions()) {
      assert.ok(
        sidewalks.some((s) => inside(point, s)),
        `réverbère ${point} hors trottoir`
      );
      assert.ok(!roads.some((r) => inside(point, r)), `réverbère ${point} sur la chaussée`);
    }
  });

  it('les immeubles ont 4 à 7 niveaux, hauteur cohérente', () => {
    for (const b of buildings) {
      assert.ok(b.floors >= 4 && b.floors <= 7);
      assert.equal(b.height, b.floors * 3.2);
    }
  });
});

describe('circulation', () => {
  it('chaque voie est sur une chaussée', () => {
    for (const lane of LANES) {
      const ends = [lane.from + 1, lane.to - 1].map((t) => (lane.axis === 'z' ? [lane.at, t] : [t, lane.at]));
      for (const end of ends)
        assert.ok(
          roads.some((r) => inside(end, r)),
          `voie ${lane.axis}=${lane.at}`
        );
    }
  });

  it('une voiture avance dans le sens de sa voie et reste dans ses bornes', () => {
    for (const car of CARS) {
      const key = car.lane.axis === 'z' ? 'z' : 'x';
      const a = carPose(car, 10)[key];
      const b = carPose(car, 10.1)[key];
      if (Math.abs(b - a) < 5) assert.equal(Math.sign(b - a), car.lane.dir, 'sens de circulation');
      for (let t = 0; t < 60; t += 0.7) {
        const p = carPose(car, t)[key];
        assert.ok(p >= car.lane.from && p <= car.lane.to);
      }
    }
  });
});

describe('construction', () => {
  it('le ciel tient dans la portée de la caméra', () => {
    assert.ok(SKY_RADIUS < FAR);
  });

  it('toute la ville coûte moins de 20 appels de dessin, sans intercepter les clics', () => {
    const city = createCity();
    let draws = 0;
    city.traverse((object) => {
      if (object.isMesh) draws += 1;
      assert.equal(object.raycast.length, 0, 'raycast neutralisé');
    });
    assert.ok(draws < 20, `${draws} maillages`);
  });
});
