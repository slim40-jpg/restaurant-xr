/**
 * @file    tests/unit/tableware.test.mjs
 * @brief   Art de la table : chaque pièce posée sur le plateau (plus 3 cm de vide), serviettes sur la table,
 *          centre des grandes tables libre pour le plat partagé, une pièce = un appel de dessin.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Lu sur les maillages instanciés produits par le module, sans navigateur.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three/webgpu';

import { LEVEL_HEIGHT, TABLE_CATALOGUE } from '../../src/world/layout.mjs';
import { TABLE_TOP_Y, tableTop } from '../../src/world/seat-layout.mjs';
import { centrepieces, coverLayout, createTableware } from '../../src/world/tableware.mjs';

const tableware = createTableware();
const pieces = new Map(tableware.children.filter((c) => c.isInstancedMesh).map((m) => [m.name, m]));

/** Boîte englobante de chaque instance, dans le monde. */
function instanceBoxes(mesh) {
  mesh.geometry.computeBoundingBox();
  const matrix = new THREE.Matrix4();
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, matrix);
    return mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
  });
}

/** Coordonnées d'un point dans le repère de la table la plus proche. */
function inTableFrame(point) {
  const entry = TABLE_CATALOGUE.reduce((best, t) =>
    Math.hypot(t.x - point.x, t.z - point.z) < Math.hypot(best.x - point.x, best.z - point.z) ? t : best
  );
  const [dx, dz] = [point.x - entry.x, point.z - entry.z];
  const [c, s] = [Math.cos(-entry.rotation), Math.sin(-entry.rotation)];
  return { entry, x: dx * c + dz * s, z: -dx * s + dz * c };
}

describe('art de la table', () => {
  it('chaque pièce repose sur le plateau à 0,77 m, aucune ne flotte ni ne le traverse', () => {
    for (const name of ['charger', 'plate', 'napkin', 'fork', 'knife', 'wine', 'tumbler', 'votive', 'vase']) {
      const mesh = pieces.get(`tableware-${name}`);
      assert.ok(mesh, `pièce ${name}`);
      for (const box of instanceBoxes(mesh)) {
        const base = box.min.y - LEVEL_HEIGHT.ground;
        assert.ok(base > TABLE_TOP_Y - 0.002 && base < TABLE_TOP_Y + 0.03, `${name} à ${base.toFixed(3)} m`);
      }
    }
  });

  it('un couvert par place, serviettes sur le plateau même aux bouts des tables longues', () => {
    const seats = TABLE_CATALOGUE.reduce((sum, t) => sum + coverLayout(t).length, 0);
    assert.equal(
      seats,
      TABLE_CATALOGUE.reduce((sum, t) => sum + t.capacity, 0)
    );
    const napkins = pieces.get('tableware-napkin');
    assert.equal(napkins.count, seats);
    for (const box of instanceBoxes(napkins)) {
      const { entry, x, z } = inTableFrame(box.getCenter(new THREE.Vector3()));
      const { isRect, halfLength, halfBreadth } = tableTop(entry);
      const fits = isRect
        ? Math.abs(x) <= halfLength - 0.03 && Math.abs(z) <= halfBreadth
        : Math.hypot(x, z) <= halfLength - 0.03;
      assert.ok(fits, `serviette hors du plateau de ${entry.id} (${x.toFixed(2)}, ${z.toFixed(2)})`);
    }
  });

  it('photophore et soliflore laissent le centre libre pour la paella des grandes tables', () => {
    for (const entry of TABLE_CATALOGUE.filter((t) => t.capacity >= 4)) {
      const { candle, vase } = centrepieces(entry);
      for (const [x, z] of [candle, vase]) assert.ok(Math.hypot(x, z) >= 0.25, `${entry.id} : ${x}, ${z}`);
    }
  });

  it('une pièce = un appel de dessin ; une flamme par table', () => {
    const flames = tableware.children.filter((c) => c.isMesh && !c.isInstancedMesh);
    assert.equal(flames.length, TABLE_CATALOGUE.length);
    assert.ok(pieces.size <= 13, `${pieces.size} maillages instanciés`);
    assert.ok(
      flames.every((f) => f.material.userData.flame),
      'flammes repérées pour le shader WGSL'
    );
  });
});
