/**
 * @file    tests/unit/experience.test.mjs
 * @brief   Expérience client : portes vivantes, essai de place, analyse sonore, bruitages et musique.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Vérifie sans navigateur ce que le client perçoit : une porte s'ouvre devant lui et se
 *          referme, une place proche du bar est plus bruyante qu'en terrasse, la musique est juste.
 */

import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

import * as THREE from 'three/webgpu';

import { installFakeDom } from './helpers/fake-dom.mjs';
import { CHART, hz } from '../../src/audio/music.mjs';
import * as STREET from '../../src/audio/sfx-street.mjs';
import * as SFX from '../../src/audio/sfx.mjs';
import { createDoorController, springStep } from '../../src/interaction/doors.mjs';
import { describeSeat, formatMeters, noiseLabel, noiseScore } from '../../src/interaction/seat-insights.mjs';
import { seatPose, SEATED_EYE } from '../../src/interaction/seat-preview.mjs';
import { TABLE_CATALOGUE } from '../../src/world/layout.mjs';
import { walkObstacleColliders } from '../../src/world/people/nav-obstacles.mjs';

// 22,05 kHz : le plus bas des taux réels ; à 8 kHz les filtres à 4 kHz dépasseraient Nyquist.
const RATE = 22050;
const tables = TABLE_CATALOGUE.map((t) => ({ x: t.x, z: t.z, status: t.status }));
const byId = (id) => TABLE_CATALOGUE.find((t) => t.id === id);

/** Racine de scène avec une porte d'entrée et une porte de cuisine en va-et-vient. */
function doorScene() {
  const root = new THREE.Group();
  const entrance = new THREE.Group();
  entrance.userData.door = { id: 'entrance-left', x: 7, z: 6.9, openAngle: -1.45, swing: false, reach: 2.2 };
  const kitchen = new THREE.Group();
  kitchen.userData.door = { id: 'kitchen', x: 3.5, z: -7, openAngle: 1.4, swing: true, reach: 1.7 };
  root.add(entrance, kitchen);
  return { root, entrance, kitchen };
}

describe('portes vivantes', () => {
  it('le ressort converge vers l’angle visé', () => {
    const d = { angle: 0, vel: 0 };
    for (let i = 0; i < 200; i += 1) springStep(d, 1.2, 22, 8.5, 1 / 60);
    assert.ok(Math.abs(d.angle - 1.2) < 0.01);
  });

  it('s’ouvre à l’approche du client, sonne, puis se referme quand il s’éloigne', () => {
    const { root, entrance } = doorScene();
    const events = [];
    const doors = createDoorController({ root, onEvent: (type, d) => events.push(`${type}:${d.kind}`) });
    const near = { x: 7, y: 1.6, z: 8 };
    for (let i = 0; i < 90; i += 1) doors.update(1 / 60, near, []);
    assert.ok(doors.openness('entrance') > 0.9, 'porte ouverte devant le client');
    assert.ok(entrance.rotation.y < -1.2, 'le vantail tourne vers l’extérieur');
    const far = { x: 0, y: 1.6, z: 0 };
    for (let i = 0; i < 240; i += 1) doors.update(1 / 60, far, []);
    assert.ok(doors.openness('entrance') < 0.05, 'porte refermée');
    assert.deepEqual(events.slice(0, 2), ['open:entrance', 'close:entrance']);
  });

  it('un passant ouvre la porte, le portier posté à côté ne la bloque pas ouverte', () => {
    const { root } = doorScene();
    const doors = createDoorController({ root });
    const far = { x: 0, y: 1.6, z: 0 };
    for (let i = 0; i < 60; i += 1) doors.update(1 / 60, far, [{ x: 8.35, z: 7.45 }]);
    assert.ok(doors.openness('entrance') < 0.05);
    for (let i = 0; i < 60; i += 1) doors.update(1 / 60, far, [{ x: 7, z: 6.1 }]);
    assert.ok(doors.openness('entrance') > 0.5);
  });

  it('la porte de cuisine bat au-delà de zéro en se refermant (va-et-vient)', () => {
    const { root, kitchen } = doorScene();
    const doors = createDoorController({ root });
    doors.toggle(kitchen);
    const far = { x: 0, y: 1.6, z: 5 };
    for (let i = 0; i < 60; i += 1) doors.update(1 / 60, far, []);
    doors.toggle(kitchen);
    let min = 0;
    for (let i = 0; i < 120; i += 1) {
      doors.update(1 / 60, far, []);
      min = Math.min(min, kitchen.rotation.y);
    }
    assert.ok(min < -0.1, `rebond attendu, minimum ${min.toFixed(2)}`);
  });
});

describe('essai de place', () => {
  it('l’œil assis est à 1,18 m et regarde le centre de la table', () => {
    const pose = seatPose({ x: 0, z: 1 }, { x: 0, z: 0 });
    assert.equal(pose.y, SEATED_EYE);
    // Avant de la caméra : (-sin yaw, -cos yaw) doit pointer vers -Z (la table).
    assert.ok(Math.abs(-Math.sin(pose.yaw)) < 1e-9 && -Math.cos(pose.yaw) < 0);
  });

  it('la terrasse est plus calme que le bar et que la table près de la cuisine', () => {
    const score = (id) => noiseScore(byId(id), tables, byId(id).zone === 'terrace');
    assert.ok(score('T18') < score('T16'));
    assert.ok(score('T18') < score('T11'));
    assert.equal(noiseLabel(score('T18')), 'Calme');
  });

  it('décrit distances, vue et conseils utiles', () => {
    const near = describeSeat(byId('T11'), { tables, zone: byId('T11').zone });
    assert.ok(near.notes.some((n) => n.includes('cuisine')));
    assert.equal(near.distances[0].key, 'kitchen');
    const window = describeSeat(byId('T01'), { tables, zone: byId('T01').zone });
    assert.match(window.view, /verrière/);
    const terrace = describeSeat(byId('T18'), { tables, zone: 'terrace' });
    assert.match(terrace.view, /pergola/);
    assert.equal(formatMeters(4.25), '4,3 m');
    assert.equal(formatMeters(12.4), '12 m');
  });

  it('le visiteur contourne îlots et tables (volumes de collision ajoutés)', () => {
    const colliders = walkObstacleColliders();
    const insideIsland = colliders.some(
      (c) => c.minX <= 0 && c.maxX >= 0 && c.minZ <= -2.6 && c.maxZ >= -2.6
    );
    assert.ok(insideIsland);
    assert.ok(colliders.every((c) => c.maxY > 1 && c.minX < c.maxX && c.minZ < c.maxZ));
  });
});

describe('bruitages et musique', () => {
  before(() => installFakeDom());

  it('chaque bruitage est fini, non muet et sous la crête', () => {
    const sounds = [
      SFX.synthHum(RATE, 2),
      SFX.synthSizzle(RATE, 2),
      SFX.synthClang(RATE),
      SFX.synthSteam(RATE),
      SFX.synthShaker(RATE),
      SFX.synthFlush(RATE),
      SFX.synthDryer(RATE),
      STREET.synthStreet(RATE, 3),
      STREET.synthDoor(RATE, 'wc'),
      STREET.synthLatch(RATE),
      STREET.synthBell(RATE),
    ];
    for (const data of sounds) {
      let peak = 0;
      for (const v of data) {
        assert.ok(Number.isFinite(v));
        peak = Math.max(peak, Math.abs(v));
      }
      assert.ok(peak > 0.3 && peak <= 0.81, `crête ${peak}`);
    }
  });

  it('une boucle est raccourcie de son fondu enchaîné', () => {
    assert.equal(SFX.synthHum(RATE, 2).length, 2 * RATE - Math.floor(RATE * 0.4));
  });

  it('la grille musicale est juste : la4 = 440 Hz, accords dans le médium', () => {
    assert.equal(hz(69), 440);
    assert.equal(CHART.length, 8);
    for (const { root, chord } of CHART) {
      assert.ok(root >= 33 && root <= 48, 'basse dans le registre de contrebasse');
      assert.ok(
        chord.every((m) => m >= 48 && m <= 72),
        'voicing dans le médium'
      );
    }
  });
});
