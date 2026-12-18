/**
 * @file    tests/unit/people.test.mjs
 * @brief   La salle vivante : hasard reproductible, navigation A*, marche, et simulation complète de la foule.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Garantit que chaque table est servie (chemin cuisine → table), que la foule suit le statut
 *          des tables et que l'accueil répond à un signe de la main — sans navigateur.
 */

import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

import * as THREE from 'three/webgpu';

import { installFakeDom } from './helpers/fake-dom.mjs';
import { TABLE_CATALOGUE } from '../../src/world/layout.mjs';
import { ROLES, generateAppearance } from '../../src/world/people/appearance.mjs';
import { NAV_BOUNDS, createCrowd } from '../../src/world/people/crowd.mjs';
import { createNavGrid } from '../../src/world/people/nav-grid.mjs';
import { SERVICE_POINTS, buildObstacles, insideShape } from '../../src/world/people/nav-obstacles.mjs';
import { stepWalker, turnToward, wrapAngle } from '../../src/world/people/path-follower.mjs';
import { createRng, hashString, pick, range } from '../../src/world/people/rng.mjs';
import { serviceSpots } from '../../src/world/people/staff.mjs';
import { createTable } from '../../src/world/furniture.mjs';

describe('rng & apparence', () => {
  it('le hasard est reproductible et borné', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 100; i += 1) {
      const v = a();
      assert.equal(v, b());
      assert.ok(v >= 0 && v < 1);
    }
    const r = createRng(7);
    for (let i = 0; i < 50; i += 1) {
      const v = range(r, 2, 3);
      assert.ok(v >= 2 && v <= 3);
    }
    assert.ok(['x', 'y'].includes(pick(r, ['x', 'y'])));
    assert.equal(hashString('T04#2'), hashString('T04#2'));
    assert.notEqual(hashString('T04#1'), hashString('T04#2'));
  });
  it('chaque rôle reçoit une apparence complète et stable', () => {
    for (const role of ROLES) {
      const look = generateAppearance(123, role);
      assert.equal(look.role, role);
      assert.deepEqual(look, generateAppearance(123, role));
      for (const key of ['skin', 'hair', 'top', 'bottom']) assert.equal(typeof look[key], 'number');
    }
  });
});

describe('navigation', () => {
  const grid = createNavGrid({ ...NAV_BOUNDS, obstacles: buildObstacles() });

  it('le passe-plat de la cuisine et la porte sont praticables', () => {
    assert.ok(grid.isFree(SERVICE_POINTS.kitchenPass.x, SERVICE_POINTS.kitchenPass.z));
    assert.ok(grid.isFree(SERVICE_POINTS.doorInside.x, SERVICE_POINTS.doorInside.z));
  });

  it('un chemin A* évite tous les obstacles', () => {
    const obstacles = buildObstacles();
    const path = grid.findPath(SERVICE_POINTS.kitchenPass, SERVICE_POINTS.doorInside);
    assert.ok(path && path.length >= 2);
    for (let i = 1; i < path.length; i += 1) {
      for (let t = 0; t <= 1; t += 0.1) {
        const x = path[i - 1].x + (path[i].x - path[i - 1].x) * t;
        const z = path[i - 1].z + (path[i].z - path[i - 1].z) * t;
        assert.ok(
          !obstacles.some((o) => insideShape(o, x, z, 0)),
          `point bloqué (${x.toFixed(2)}, ${z.toFixed(2)})`
        );
      }
    }
  });

  it('chacune des 20 tables est atteignable depuis la cuisine', () => {
    for (const table of TABLE_CATALOGUE) {
      assert.ok(serviceSpots(grid, table).length > 0, `${table.id} inaccessible aux serveurs`);
    }
  });

  it('un marcheur suit son trajet et arrive', () => {
    const walker = {
      x: 0,
      z: 0,
      heading: 0,
      path: [
        { x: 0, z: 1 },
        { x: 1, z: 1 },
      ],
      index: 0,
      speed: 1.2,
    };
    let arrived = false;
    for (let i = 0; i < 200 && !arrived; i += 1) arrived = stepWalker(walker, 1 / 30).arrived;
    assert.ok(arrived);
    assert.ok(Math.hypot(walker.x - 1, walker.z - 1) < 1e-3);
  });

  it('les angles restent dans ]-π, π] et la rotation est bornée', () => {
    assert.ok(
      Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-9 || Math.abs(wrapAngle(3 * Math.PI) + Math.PI) < 1e-9
    );
    assert.ok(Math.abs(turnToward(0, 2, 0.1) - 0.1) < 1e-9);
    assert.ok(Math.abs(turnToward(0, 0.05, 0.1) - 0.05) < 1e-9);
  });
});

describe('foule (simulation complète)', () => {
  let tablesGroup;
  let crowd;

  before(() => {
    installFakeDom();
    tablesGroup = new THREE.Group();
    TABLE_CATALOGUE.forEach((entry) => tablesGroup.add(createTable(entry)));
    crowd = createCrowd({ tablesGroup });
  });

  it('occupe les tables, met le personnel au travail et fait venir des visiteurs', () => {
    for (let i = 0; i < 600; i += 1) crowd.update(1 / 20, i / 20, { x: 0, y: 1.6, z: 0 });
    const { diners, staff } = crowd.stats();
    assert.ok(diners >= 20, `seulement ${diners} convives`);
    assert.ok(staff >= 10, `seulement ${staff} membres du personnel`);
  });

  it('une table libérée se vide, une table occupée se remplit', () => {
    const table = tablesGroup.children.find((t) => t.userData.status === 'occupied');
    const before = crowd.stats().diners;
    table.userData.status = 'available';
    crowd.setTableStatus(table.userData.id, 'available');
    assert.ok(crowd.stats().diners < before);
    table.userData.status = 'occupied';
    crowd.setTableStatus(table.userData.id, 'occupied');
    assert.equal(crowd.stats().diners, before);
  });

  it('le portier répond au signe de la main à l’entrée, personne au fond de la salle', () => {
    assert.equal(
      crowd.respondToWave({ x: SERVICE_POINTS.doorman.x, z: SERVICE_POINTS.doorman.z + 2 }),
      'doorman'
    );
    assert.equal(crowd.respondToWave({ x: -10, z: -6.5 }), null);
  });
});
