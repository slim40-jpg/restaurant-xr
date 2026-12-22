/**
 * @file    tests/e2e/layout.spec.mjs
 * @brief   Géométrie réelle de la scène : aucun meuble, aucune table, aucune décoration murale
 *          n'est noyé dans un mur, une paroi courbe d'angle ou une colonne de fonte.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Complète `scripts/check-layout.mjs` (plan en Node) en mesurant les maillages construits :
 *          un décalage dans un fichier de décor qui ne passe pas par `floor-plan.mjs` est vu ici.
 */

import { expect, test } from '@playwright/test';

test('aucun meuble ni décor noyé dans un mur, une paroi courbe ou une colonne', async ({ page }) => {
  await page.goto('/?demo&debug');
  await page.waitForFunction(() => window.__rxr?.tablesGroup?.children.length >= 16);

  const offenders = await page.evaluate(async () => {
    const THREE = await import('three/webgpu');
    const tables = window.__rxr.tablesGroup;
    const restaurant = tables.parent;
    restaurant.updateMatrixWorld(true);
    const roots = [tables, ...['props', 'el-nacional', 'decor'].map((n) => restaurant.getObjectByName(n))];

    // Plan de la nef (floor-plan.mjs) : axe des parois courbes à 2,2 m des angles, colonnes,
    // nu extérieur des murs (au-delà, l'objet se voit depuis la rue).
    const corners = [
      [-11, -7],
      [11, -7],
      [11, 7],
      [-11, 7],
    ];
    const columns = [-4.4, 0, 4.4].flatMap((z) => [-10.55, 10.55].map((x) => [x, z]));
    const box = new THREE.Box3();
    const sphere = new THREE.Sphere();
    const found = new Map();

    const nearestOnBox = (cx, cz) =>
      Math.hypot(Math.max(box.min.x - cx, 0, cx - box.max.x), Math.max(box.min.z - cz, 0, cz - box.max.z));
    const inside = (object, key) => {
      for (let o = object; o; o = o.parent) if (o.userData?.[key]) return true;
      return false;
    };
    const label = (object) => {
      const names = [];
      for (let o = object; o && o !== restaurant; o = o.parent) {
        if (o.name || o.userData?.id) names.push(o.userData?.id ?? o.name);
      }
      return names.reverse().join('/') || 'sans nom';
    };

    // Un maillage instancié (couverts) se contrôle pièce par pièce : sa boîte d'ensemble couvre la salle.
    const pieces = (mesh) => {
      if (!mesh.isInstancedMesh) return [{ matrix: mesh.matrixWorld, name: label(mesh) }];
      return Array.from({ length: mesh.count }, (_, i) => {
        const matrix = new THREE.Matrix4();
        mesh.getMatrixAt(i, matrix);
        return { matrix: matrix.premultiply(mesh.matrixWorld), name: `${label(mesh)}#${i}` };
      });
    };

    for (const root of roots) {
      root.traverse((mesh) => {
        if (!mesh.isMesh || !mesh.visible || inside(mesh, 'isPerson')) return;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
        for (const piece of pieces(mesh)) checkPiece(mesh, piece);
      });
    }

    function checkPiece(mesh, { matrix, name }) {
      box.copy(mesh.geometry.boundingBox).applyMatrix4(matrix);
      if (box.isEmpty() || box.min.y > 7.4) return;
      const centre = box.getCenter(new THREE.Vector3());
      // Couverts de la terrasse : hors de la nef, contrôlés ailleurs.
      if (Math.abs(centre.x) > 11 || Math.abs(centre.z) > 7) return;
      sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(matrix);

      const why = [];
      for (const [cx, cz] of corners) {
        // Deux minorants de la distance réelle à l'angle : on garde le plus fort.
        const nearSphere = Math.hypot(sphere.center.x - cx, sphere.center.z - cz) - sphere.radius;
        const near = Math.max(nearestOnBox(cx, cz), nearSphere);
        if (near < 2.2) why.push(`paroi courbe (${cx}, ${cz}) à ${near.toFixed(2)} m`);
      }
      if (Math.max(Math.abs(box.min.x), Math.abs(box.max.x)) > 11.1) why.push('traverse le mur');
      if (Math.max(Math.abs(box.min.z), Math.abs(box.max.z)) > 7.1) why.push('traverse le mur');
      if (box.max.y > 0.2 && !inside(mesh, 'wrapsColumn')) {
        for (const [cx, cz] of columns) {
          if (nearestOnBox(cx, cz) < 0.17) why.push(`colonne (${cx}, ${cz})`);
        }
      }
      if (why.length) found.set(`${name} : ${why.join(', ')}`, true);
    }
    return [...found.keys()];
  });

  expect(offenders).toEqual([]);
});
