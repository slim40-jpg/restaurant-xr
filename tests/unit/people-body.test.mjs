/**
 * @file    tests/unit/people-body.test.mjs
 * @brief   Corps continus : un maillage par personne, peau bien pondérée, articulations qui plient
 *          la bonne zone, tenues peintes au bon endroit.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Sans navigateur : la déformation est calculée par Three.js (applyBoneTransform) comme
 *          le ferait le GPU, et les tenues sont lues sur les fonctions de peinture.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { ROLES, generateAppearance } from '../../src/world/people/appearance.mjs';
import { BONES, sampleRows } from '../../src/world/people/loft.mjs';
import { armPainter, isFeminine, torsoPainter } from '../../src/world/people/outfit.mjs';
import { createPerson } from '../../src/world/people/person.mjs';

/** Position déformée d'un sommet, dans le repère du personnage. */
function skinned(person, index) {
  person.root.updateMatrixWorld(true);
  person.body.skeleton.update();
  return person.body.applyBoneTransform(
    index,
    new THREE.Vector3().fromBufferAttribute(person.body.geometry.attributes.position, index)
  );
}

/** Indice du sommet le plus proche d'un point du corps au repos. */
function nearest(person, x, y, z) {
  const p = person.body.geometry.attributes.position;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < p.count; i += 1) {
    const d = (p.getX(i) - x) ** 2 + (p.getY(i) - y) ** 2 + (p.getZ(i) - z) ** 2;
    if (d < bestD) [best, bestD] = [i, d];
  }
  return best;
}

describe('corps continus', () => {
  it('chaque rôle donne un seul maillage animé par 14 os, poids normalisés', () => {
    for (const [i, role] of ROLES.entries()) {
      const person = createPerson(generateAppearance(40 + i, role));
      assert.ok(person.body.isSkinnedMesh);
      assert.equal(person.body.skeleton.bones.length, BONES.length);
      const { skinIndex, skinWeight } = person.body.geometry.attributes;
      for (let v = 0; v < skinWeight.count; v += 1) {
        const sum = skinWeight.getX(v) + skinWeight.getY(v) + skinWeight.getZ(v) + skinWeight.getW(v);
        assert.ok(Math.abs(sum - 1) < 1e-5, `${role} : poids ${sum} au sommet ${v}`);
        assert.ok(skinIndex.getX(v) < BONES.length);
      }
      assert.equal(person.body.raycast.length, 0, 'le corps ne doit pas être testé par les rayons');
    }
  });

  it('au repos, la peau ne bouge pas ; plier le coude bouge la main, pas la tête', () => {
    const person = createPerson(generateAppearance(7, 'guest'));
    const hand = nearest(person, 0.19 * person.look.build, 0.75, 0);
    const head = nearest(person, 0, 1.75, 0);
    const restHand = skinned(person, hand).clone();
    const geo = new THREE.Vector3().fromBufferAttribute(person.body.geometry.attributes.position, hand);
    assert.ok(restHand.distanceTo(geo) < 1e-4, 'la pose de repos doit reproduire la géométrie');
    const restHead = skinned(person, head).clone();
    person.joints.elbowL.rotation.x = -1.2;
    assert.ok(skinned(person, hand).distanceTo(restHand) > 0.1, 'la main suit l’avant-bras');
    assert.ok(skinned(person, head).distanceTo(restHead) < 1e-4, 'la tête ne bouge pas');
  });

  it('assis, le genou emmène la chaussure vers l’avant', () => {
    const person = createPerson(generateAppearance(11, 'guest'));
    const toe = nearest(person, 0.095 * person.look.build, 0.02, 0.19);
    const before = skinned(person, toe).clone();
    person.joints.hipL.rotation.x = -1.5;
    person.joints.kneeL.rotation.x = 1.42;
    const after = skinned(person, toe);
    assert.ok(after.z > before.z + 0.25, `chaussure à z = ${after.z.toFixed(2)}`);
  });
});

describe('tenues et silhouettes', () => {
  it('serveur : chemise blanche dans le V du gilet, gilet sur les côtés et au dos', () => {
    const waiter = generateAppearance(3, 'waiter');
    const paint = torsoPainter(waiter);
    assert.equal(paint(0, 1.38, 0.1), waiter.top);
    assert.equal(paint(0.12, 1.3, 0.05), waiter.vest);
    assert.equal(paint(0, 1.3, -0.1), waiter.vest);
    assert.equal(paint(0, 0.95, 0.1), waiter.bottom);
  });

  it('hôte : cravate au milieu du plastron ; manches courtes : avant-bras nus', () => {
    const host = generateAppearance(5, 'host');
    assert.equal(torsoPainter(host)(0, 1.3, 0.1), host.tie);
    const guest = { ...generateAppearance(9, 'guest'), sleeves: 'short' };
    assert.equal(armPainter(guest)(0.19, 1.0), guest.skin);
    assert.notEqual(armPainter(guest)(0.19, 1.35), guest.skin);
  });

  it('silhouette féminine : jupe ou cheveux longs, jamais avec une barbe', () => {
    assert.ok(isFeminine({ skirt: true, beard: false, hairStyle: 'short' }));
    assert.ok(isFeminine({ skirt: false, beard: false, hairStyle: 'bob' }));
    assert.ok(!isFeminine({ skirt: false, beard: true, hairStyle: 'long' }));
  });

  it('les sections interpolées gardent des rayons positifs et une hauteur croissante', () => {
    const rows = sampleRows(
      [
        { y: 0, rx: 0.01 },
        { y: 0.1, rx: 0.08 },
        { y: 0.2, rx: 0.01 },
      ],
      0.01
    );
    assert.ok(rows.length >= 20);
    for (let i = 1; i < rows.length; i += 1) {
      assert.ok(rows[i].y > rows[i - 1].y);
      assert.ok(rows[i].rx > 0 && rows[i].rz > 0 && rows[i].rb > 0);
    }
  });
});
