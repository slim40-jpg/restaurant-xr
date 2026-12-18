/**
 * @file    tests/unit/xr.test.mjs
 * @brief   Logique WebXR testable sans casque : rayons, téléportation, haptique, sessions, gestes, AR.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Les objets XR (XRFrame, XRHitTestResult, XRAnchor, gamepad) sont simulés : on vérifie ce que
 *          le code en fait à chaque image, pas que le navigateur existe.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three/webgpu';

import { describeDistance } from '../../src/xr/ar.mjs';
import { createDepthProbe, scaleForDistance } from '../../src/xr/ar/depth.mjs';
import { luminance } from '../../src/xr/ar/light-estimation.mjs';
import { createPlacement } from '../../src/xr/ar/placement.mjs';
import { createPlaneVisualizer, polygonGeometry } from '../../src/xr/ar/planes.mjs';
import { createWaveDetector } from '../../src/xr/body-gestures.mjs';
import { PATTERNS, actuatorOf, playHaptic } from '../../src/xr/haptics.mjs';
import { boardContent } from '../../src/xr/menu-layer.mjs';
import { VR_SESSION_INIT, buildArSessionInit, grantedFeatures } from '../../src/xr/session-config.mjs';
import { intersectFloor, isValidTeleport, pickTableAlongRay } from '../../src/xr/table-ray.mjs';
import { TABLE_CATALOGUE } from '../../src/world/layout.mjs';
import { WALK_COLLIDERS, surfaceHeightAt } from '../../src/world/walkable.mjs';

const ray = (origin, direction) => ({
  origin: new THREE.Vector3(...origin),
  direction: new THREE.Vector3(...direction).normalize(),
});

describe('rayons et téléportation', () => {
  it('vise la table la plus proche le long du rayon', () => {
    const target = TABLE_CATALOGUE.find((t) => t.id === 'T13');
    const hit = pickTableAlongRay(ray([target.x, 1.6, target.z + 3], [0, -0.3, -1]), TABLE_CATALOGUE);
    assert.equal(hit?.table.id, 'T13');
  });
  it('ne touche rien en visant le plafond', () => {
    assert.equal(pickTableAlongRay(ray([0, 1.6, 0], [0, 1, 0]), TABLE_CATALOGUE), null);
  });
  it('intersecte le sol devant soi et jamais derrière', () => {
    const p = intersectFloor(ray([0, 1.6, 0], [0, -1, -1]));
    assert.ok(Math.abs(p.z + 1.6) < 1e-6);
    assert.equal(intersectFloor(ray([0, 1.6, 0], [0, 0.2, -1])), null);
  });
  it('refuse une téléportation dans un mur ou hors du restaurant', () => {
    const wall = WALK_COLLIDERS.find((c) => c.minY < 1.5);
    const inside = { x: (wall.minX + wall.maxX) / 2, z: (wall.minZ + wall.maxZ) / 2 };
    assert.equal(isValidTeleport(inside, surfaceHeightAt, WALK_COLLIDERS), false);
    assert.equal(isValidTeleport({ x: 500, z: 500 }, surfaceHeightAt, WALK_COLLIDERS), false);
    assert.equal(isValidTeleport({ x: 6.6, z: 9.6 }, surfaceHeightAt, WALK_COLLIDERS), true);
  });
});

describe('haptique', () => {
  it('joue chaque impulsion du motif avec la bonne intensité', () => {
    const pulses = [];
    const source = { gamepad: { hapticActuators: [{ pulse: (i, d) => pulses.push([i, d]) }] } };
    const schedule = (fn) => fn();
    assert.equal(playHaptic(source, 'success', schedule), true);
    assert.deepEqual(
      pulses,
      PATTERNS.success.map(([i, d]) => [i, d])
    );
  });
  it('ignore silencieusement une main nue ou une source absente', () => {
    assert.equal(actuatorOf({ hand: {} }), null);
    assert.equal(playHaptic(null, 'select'), false);
  });
});

describe('descripteurs de session', () => {
  it('AR : hit-test et webgpu requis, les capteurs du monde réel en option', () => {
    const root = { id: 'overlay' };
    const init = buildArSessionInit(root);
    assert.deepEqual(init.requiredFeatures, ['hit-test', 'webgpu']);
    for (const f of ['anchors', 'plane-detection', 'depth-sensing', 'light-estimation', 'dom-overlay']) {
      assert.ok(init.optionalFeatures.includes(f), f);
    }
    assert.equal(init.domOverlay.root, root);
    assert.equal(buildArSessionInit(null).domOverlay, undefined);
  });
  it('VR : mains, corps, vues secondaires et couches demandées', () => {
    for (const f of ['hand-tracking', 'body-tracking', 'secondary-views', 'layers']) {
      assert.ok(VR_SESSION_INIT.optionalFeatures.includes(f), f);
    }
    assert.deepEqual(grantedFeatures({ enabledFeatures: ['hit-test'] }), ['hit-test']);
    assert.deepEqual(grantedFeatures({}), []);
  });
});

describe('signe de la main', () => {
  it('détecte une main levée qui se balance', () => {
    const wave = createWaveDetector();
    let fired = false;
    for (let i = 0; i < 60 && !fired; i += 1) {
      fired = wave.update(1 / 30, { x: Math.sin(i * 0.6) * 0.15, y: 1.8 }, 1.6);
    }
    assert.ok(fired);
  });
  it('ignore une main baissée ou immobile', () => {
    const wave = createWaveDetector();
    for (let i = 0; i < 90; i += 1) {
      assert.equal(wave.update(1 / 30, { x: Math.sin(i * 0.6) * 0.15, y: 1.0 }, 1.6), false);
      assert.equal(wave.update(1 / 30, { x: 0.1, y: 1.9 }, 1.6), false);
    }
  });
});

describe('AR : placement, plans, profondeur, lumière', () => {
  const space = {};

  function fakeHit(x, z, createAnchor) {
    const matrix = new THREE.Matrix4().makeTranslation(x, 0.74, z).toArray();
    return { getPose: () => ({ transform: { matrix } }), createAnchor };
  }

  it('pose la maquette sur le hit-test puis la suit via l’ancre à chaque image', async () => {
    const scene = new THREE.Scene();
    const target = new THREE.Group();
    const anchor = { anchorSpace: {}, delete() {} };
    const placement = createPlacement({ scene, target });
    await placement.start({
      requestReferenceSpace: async () => ({}),
      requestHitTestSource: async () => ({ cancel() {} }),
    });
    const hit = fakeHit(1, -2, async () => anchor);
    placement.update({ getHitTestResults: () => [hit] }, space);
    assert.equal(placement.reticle.visible, true);
    assert.equal(await placement.place(), true);
    assert.equal(placement.mode, 'anchor');
    assert.ok(Math.abs(target.position.x - 1) < 1e-6 && Math.abs(target.position.z + 2) < 1e-6);

    // Le suivi corrige l'ancre de 3 cm : la maquette suit.
    const corrected = { position: { x: 1.03, y: 0.74, z: -2 }, orientation: { x: 0, y: 0, z: 0, w: 1 } };
    placement.update({ trackedAnchors: new Set([anchor]), getPose: () => ({ transform: corrected }) }, space);
    assert.ok(Math.abs(target.position.x - 1.03) < 1e-6);
  });

  it('garde une pose figée si les ancres sont refusées', async () => {
    const placement = createPlacement({ scene: new THREE.Scene(), target: new THREE.Group() });
    await placement.start({
      requestReferenceSpace: async () => ({}),
      requestHitTestSource: async () => ({ cancel() {} }),
    });
    placement.update(
      { getHitTestResults: () => [fakeHit(0, 0, async () => Promise.reject(new Error('refus')))] },
      space
    );
    const warn = console.warn;
    console.warn = () => {};
    await placement.place();
    console.warn = warn;
    assert.equal(placement.mode, 'hit-test');
  });

  it('dessine, met à jour puis retire les plans détectés', () => {
    const scene = new THREE.Scene();
    const planes = createPlaneVisualizer({ scene });
    const square = [
      { x: -1, z: -1 },
      { x: 1, z: -1 },
      { x: 1, z: 1 },
      { x: -1, z: 1 },
    ];
    const plane = { polygon: square, orientation: 'horizontal', lastChangedTime: 1, planeSpace: {} };
    const pose = { transform: { matrix: new THREE.Matrix4().toArray() } };
    assert.equal(planes.update({ detectedPlanes: new Set([plane]), getPose: () => pose }, space), 1);
    assert.equal(planes.update({ detectedPlanes: new Set(), getPose: () => pose }, space), 0);
    const geometry = polygonGeometry(square);
    geometry.computeBoundingBox();
    assert.ok(Math.abs(geometry.boundingBox.max.y) < 1e-6, 'le polygone doit rester horizontal');
  });

  it('lit la profondeur au centre et en déduit l’échelle', () => {
    const probe = createDepthProbe();
    const frame = {
      session: { depthUsage: 'cpu-optimized' },
      getViewerPose: () => ({ views: [{}] }),
      getDepthInformation: () => ({ getDepthInMeters: (u, v) => (u === 0.5 && v === 0.5 ? 1.2 : 0) }),
    };
    assert.equal(probe.update(frame, space), 1.2);
    assert.equal(probe.update({ session: { depthUsage: 'gpu-optimized' } }, space), null);
    assert.ok(scaleForDistance(0.3) < scaleForDistance(1.2));
    assert.ok(scaleForDistance(10) <= 0.08 && scaleForDistance(0) >= 0.025);
    assert.equal(describeDistance(1.2), ' Surface à 1,20 m.');
    assert.equal(describeDistance(null), '');
  });

  it('calcule la luminance de la lumière estimée', () => {
    assert.ok(Math.abs(luminance({ x: 1, y: 1, z: 1 }) - 1) < 1e-9);
    assert.ok(luminance({ x: 0, y: 1, z: 0 }) > luminance({ x: 0, y: 0, z: 1 }));
  });
});

describe('ardoise en couche XR', () => {
  it('annonce les tables libres et passe à « complet »', () => {
    const tables = [
      { status: 'available' },
      { status: 'available' },
      { status: 'occupied' },
      { status: 'reserved' },
    ];
    const { title, lines } = boardContent(tables);
    assert.match(title, /Ce soir/);
    assert.match(lines[0], /^2 tables libres/);
    assert.match(lines[1], /1 tables en service · 1 réservées/);
    assert.equal(boardContent([{ status: 'occupied' }]).lines[0], 'Complet ce soir');
    assert.match(boardContent([{ status: 'available' }]).lines[0], /^1 table libre /);
  });
});
