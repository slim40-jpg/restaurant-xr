/**
 * @file    src/world/city.mjs
 * @brief   La ville autour du restaurant : rues, trottoirs, réverbères et quatre rangs d'immeubles.
 * @author  Wassim Hajji — Monde 3D
 * @date    2026-12-22
 * @role    « Près de la fenêtre · vue extérieure » ne veut rien dire si la baie donne sur le vide :
 *          la baie ouest donne désormais sur une rue et ses immeubles, la terrasse sur une avenue.
 *          Le soir, fenêtres et vitrines s'allument (uniform `night`), les réverbères posent leurs
 *          flaques de lumière. Une vingtaine d'appels de dessin au total (géométries fusionnées).
 */

import * as THREE from 'three/webgpu';
import { color, mix, texture, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { night } from '../render/time-of-day.mjs';
import { FACADE_GRID, FACADE_STYLES, paintFacade } from './city-textures.mjs';
import { createTraffic } from './city-traffic.mjs';
import { poolMaterial } from './light-pools.mjs';

/** Rangs d'immeubles : ligne de façade (`at`), étendue, côté vers lequel la façade regarde. */
export const ROWS = Object.freeze([
  { name: 'ouest', axis: 'z', at: -24, from: -34, to: 34, facing: 1, floors: [4, 6] },
  { name: 'sud', axis: 'x', at: 29, from: -14, to: 34, facing: -1, floors: [5, 7] },
  { name: 'est', axis: 'z', at: 13, from: -34, to: 16.5, facing: -1, floors: [4, 6] },
  { name: 'nord', axis: 'x', at: -9.5, from: -11, to: 13, facing: 1, floors: [6, 7] },
]);
/** Chaussées et trottoirs : [minX, maxX, minZ, maxZ, hauteur]. */
export const STREETS = Object.freeze({
  roads: [
    [-21, -14, -35, 35, -0.2],
    [-14, 35, 19.5, 26, -0.2],
  ],
  sidewalks: [
    [-14, -11.05, -35, 16.8, -0.12],
    [-24, -21, -35, 35, -0.12],
    [-14, 35, 16.8, 19.5, -0.12],
    [-14, 35, 26, 29, -0.12],
  ],
});
/** Réverbères : bord de trottoir côté chaussée, tous les 10 m. */
export const LAMP_LINES = Object.freeze([
  { axis: 'z', at: -13.6, from: -30, to: 10 },
  { axis: 'z', at: -21.4, from: -30, to: 30 },
  { axis: 'x', at: 19.1, from: -10, to: 30 },
  { axis: 'x', at: 26.4, from: -10, to: 30 },
]);
const BODY_DEPTH = 10;

/** Générateur pseudo-aléatoire déterministe. */
function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/**
 * Découpe les rangs en immeubles.
 * @returns {Array<{ row: string, x: number, z: number, width: number, height: number, floors: number,
 *   axis: string, facing: number, style: number, offset: number }>} Façades (centre au sol).
 */
export function cityBuildings() {
  const rand = seeded(7);
  const buildings = [];
  for (const row of ROWS) {
    for (let start = row.from; start < row.to - 2;) {
      const width = Math.min(8 + Math.round(rand() * 5), row.to - start);
      const floors = row.floors[0] + Math.floor(rand() * (row.floors[1] - row.floors[0] + 1));
      const along = start + width / 2;
      buildings.push({
        row: row.name,
        x: row.axis === 'z' ? row.at : along,
        z: row.axis === 'z' ? along : row.at,
        width,
        height: floors * FACADE_GRID.floorHeight,
        floors,
        axis: row.axis,
        facing: row.facing,
        style: Math.floor(rand() * FACADE_STYLES.length),
        offset: Math.round(rand() * 3) / FACADE_GRID.bays,
      });
      start += width;
    }
  }
  return buildings;
}

/** Matrice qui oriente un plan (normale +Z) vers la rue, à sa place. */
function facadeMatrix(b, depth = 0) {
  const yaw = b.axis === 'z' ? (b.facing > 0 ? Math.PI / 2 : -Math.PI / 2) : b.facing > 0 ? 0 : Math.PI;
  const back = -depth / 2;
  const dx = b.axis === 'z' ? back * b.facing : 0;
  const dz = b.axis === 'x' ? back * b.facing : 0;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(b.x + dx, b.height / 2 - 0.12, b.z + dz),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
    new THREE.Vector3(1, 1, 1)
  );
}

/** Façade : plan texturé dont les UV répètent les travées et ne montrent que les niveaux présents. */
function facadeGeometry(b) {
  const geometry = new THREE.PlaneGeometry(b.width, b.height);
  const uv = geometry.attributes.uv;
  const span = FACADE_GRID.bays * FACADE_GRID.bayWidth;
  for (let i = 0; i < uv.count; i += 1)
    uv.setXY(i, uv.getX(i) * (b.width / span) + b.offset, uv.getY(i) * (b.floors / FACADE_GRID.floors));
  return geometry.applyMatrix4(facadeMatrix(b, -0.01));
}

/** Matériau de façade : albedo le jour, fenêtres et vitrines allumées la nuit. */
function facadeMaterial(style) {
  const { albedo, glow } = paintFacade(style);
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.85 });
  material.colorNode = texture(albedo);
  material.emissiveNode = texture(glow).rgb.mul(night).mul(1.25);
  return material;
}

/** Bandes de sol (chaussées ou trottoirs) fusionnées en un seul maillage. */
function strips(rects, material) {
  const parts = rects.map(([minX, maxX, minZ, maxZ, y]) =>
    new THREE.PlaneGeometry(maxX - minX, maxZ - minZ)
      .rotateX(-Math.PI / 2)
      .translate((minX + maxX) / 2, y, (minZ + maxZ) / 2)
  );
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  mesh.receiveShadow = true;
  return mesh;
}

/** Positions des réverbères le long des trottoirs. */
export function lampPositions() {
  return LAMP_LINES.flatMap((line) => {
    const points = [];
    for (let t = line.from; t <= line.to; t += 10)
      points.push(line.axis === 'z' ? [line.at, t] : [t, line.at]);
    return points;
  });
}

/** Réverbères : fûts de fonte, lanternes allumées le soir, flaque de lumière au sol. */
function streetLamps() {
  const group = new THREE.Group();
  const points = lampPositions();
  const dummy = new THREE.Object3D();
  const place = (geometry, material, y, scale = 1) => {
    const mesh = new THREE.InstancedMesh(geometry, material, points.length);
    points.forEach(([x, z], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(scale, 1, scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    group.add(mesh);
  };
  const iron = new THREE.MeshStandardMaterial({ color: 0x1d1f21, roughness: 0.6, metalness: 0.5 });
  const lantern = new THREE.MeshBasicNodeMaterial();
  lantern.colorNode = mix(vec3(0.32, 0.31, 0.28), color(0xffc27a).mul(3.2), night);
  place(new THREE.CylinderGeometry(0.06, 0.09, 4.6, 8), iron, 2.18);
  place(new THREE.SphereGeometry(0.22, 12, 8), lantern, 4.6);
  place(
    new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2),
    poolMaterial({ strength: 0.3, falloff: 1.6 }),
    -0.11,
    3.2
  );
  return group;
}

/**
 * Construit la ville. Le groupe est rangé dans l'environnement : masqué en AR avec la coquille.
 * @returns {THREE.Group} Rues, immeubles, réverbères et circulation.
 */
export function createCity() {
  const city = new THREE.Group();
  city.name = 'city';
  const buildings = cityBuildings();
  FACADE_STYLES.forEach((style, index) => {
    const own = buildings.filter((b) => b.style === index);
    if (own.length) city.add(new THREE.Mesh(mergeGeometries(own.map(facadeGeometry)), facadeMaterial(style)));
  });
  const bodies = buildings.map((b) =>
    new THREE.BoxGeometry(b.width, b.height + 0.6, BODY_DEPTH).applyMatrix4(facadeMatrix(b, BODY_DEPTH))
  );
  city.add(
    new THREE.Mesh(
      mergeGeometries(bodies),
      new THREE.MeshStandardMaterial({ color: 0x5b5650, roughness: 0.95 })
    )
  );
  city.add(strips(STREETS.roads, new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: 0.92 })));
  city.add(strips(STREETS.sidewalks, new THREE.MeshStandardMaterial({ color: 0x8c877e, roughness: 0.9 })));
  city.add(streetLamps(), createTraffic());
  city.traverse((object) => {
    object.userData.decorative = true;
    object.raycast = () => {};
  });
  return city;
}
