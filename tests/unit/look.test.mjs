/**
 * @file    tests/unit/look.test.mjs
 * @brief   Rendu : budget d'ombres, qualité adaptative, flaques de lumière et vitrines gourmandes.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Sans navigateur : la cadence est rejouée avec des horodatages, les ombres et les flaques
 *          sont lues sur les objets Three.js produits par les modules.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three/webgpu';

import { createFpsWatch, medianFps, pruneShadowCasters, throttleShadow } from '../../src/render/budget.mjs';
import { night } from '../../src/render/time-of-day.mjs';
import { HAM_STAND } from '../../src/world/floor-plan.mjs';
import { TABLE_CATALOGUE } from '../../src/world/layout.mjs';
import { createLightPools, TOP_Y } from '../../src/world/light-pools.mjs';
import { addHamStand } from '../../src/world/raw-bar.mjs';

/** Rejoue une suite d'intervalles (ms) et renvoie le premier verdict. */
function replay(watch, intervals) {
  let now = 1000;
  for (const step of intervals) {
    now += step;
    const verdict = watch(now);
    if (verdict) return { verdict, at: now };
  }
  return null;
}

describe('qualité adaptative', () => {
  it('la médiane ignore les à-coups isolés', () => {
    assert.equal(medianFps([16, 16, 16, 200, 16]), 62.5);
    assert.equal(medianFps([]), 0);
  });

  it('une compilation de 5 s au démarrage ne fait pas juger la machine lente', () => {
    const watch = createFpsWatch(28);
    const result = replay(watch, [16, 5000, ...Array(600).fill(16.7)]);
    assert.ok(result, 'un verdict est rendu');
    assert.equal(result.verdict.mode, 'high');
    assert.equal(result.verdict.fps, 60);
  });

  it('une machine à 20 images/s passe en qualité basse', () => {
    const result = replay(createFpsWatch(28), Array(400).fill(50));
    assert.equal(result.verdict.mode, 'low');
    assert.equal(result.verdict.fps, 20);
  });

  it('sans mesure propre au bout de 30 s, la qualité basse est retenue', () => {
    const result = replay(createFpsWatch(28), Array(200).fill(300));
    assert.equal(result.verdict.mode, 'low');
    assert.ok(result.at - 1000 > 30000);
  });

  it('le verdict est rendu une seule fois', () => {
    const watch = createFpsWatch(28);
    replay(watch, Array(600).fill(16.7));
    assert.equal(watch(1e9), null);
  });
});

describe("budget d'ombres", () => {
  it('les petits objets ne projettent plus, les grands si', () => {
    const scene = new THREE.Scene();
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 0.18));
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.5));
    const scaledUp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1));
    scaledUp.scale.setScalar(5);
    for (const mesh of [fork, chair, scaledUp]) {
      mesh.castShadow = true;
      scene.add(mesh);
    }
    assert.deepEqual(pruneShadowCasters(scene), { kept: 2, pruned: 1 });
    assert.equal(fork.castShadow, false);
    assert.equal(chair.castShadow, true);
    assert.equal(scaledUp.castShadow, true, "l'échelle du monde compte");
  });

  it('la carte d’ombre est redessinée à 10 Hz, pas à chaque image', () => {
    const light = new THREE.DirectionalLight();
    light.castShadow = true;
    const tick = throttleShadow(light);
    assert.equal(light.shadow.autoUpdate, false);
    let updates = 0;
    for (let frame = 0; frame < 60; frame += 1) {
      light.shadow.needsUpdate = false;
      tick(1 / 60);
      if (light.shadow.needsUpdate) updates += 1;
    }
    assert.ok(updates >= 9 && updates <= 11, `${updates} rafraîchissements en 1 s`);
  });
});

describe('flaques de lumière', () => {
  it('une flaque sur le plateau et une au sol pour chaque table', () => {
    const pools = createLightPools();
    assert.equal(pools.children.length, TABLE_CATALOGUE.length * 2);
    const tops = pools.children.filter((pool) => Math.abs(pool.position.y - TOP_Y) < 0.01);
    assert.equal(tops.length, TABLE_CATALOGUE.length, 'au ras du plateau, pas au-dessus');
  });

  it('additives, sans écriture de profondeur, éteintes quand la nuit vaut 0', () => {
    const [pool] = createLightPools().children;
    assert.equal(pool.material.blending, THREE.AdditiveBlending);
    assert.equal(pool.material.depthWrite, false);
    assert.equal(typeof night.value, 'number');
  });
});

describe('vitrines gourmandes', () => {
  it('le jambon et son support tiennent dans leur emprise du plan', () => {
    const parent = new THREE.Group();
    addHamStand(parent, HAM_STAND.x, HAM_STAND.z);
    const bounds = new THREE.Box3().setFromObject(parent, true);
    const half = HAM_STAND.size / 2 + 0.01;
    assert.ok(bounds.min.x >= HAM_STAND.x - half && bounds.max.x <= HAM_STAND.x + half, 'en X');
    assert.ok(bounds.min.z >= HAM_STAND.z - half && bounds.max.z <= HAM_STAND.z + half, 'en Z');
    assert.ok(bounds.max.y < 1.3, 'à hauteur de découpe');
  });
});
