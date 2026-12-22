/**
 * @file    src/world/tableware.mjs
 * @brief   Art de la table : couverts dressés sur chaque table, photophore allumé, soliflore.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-11-11
 * @role    Une table de luxe se lit à son dressage : assiette de présentation dorée, assiette blanche,
 *          serviette lie-de-vin, fourchette et couteau, verre à vin à pied et gobelet ; un photophore sur
 *          chaque table, un soliflore sur les grandes. Tout est posé au ras du plateau (0,77 m) et
 *          instancié : une pièce = un appel de dessin pour toute la salle (environ 15 au lieu de 220).
 *          Le centre des grandes tables reste libre pour le plat partagé (people/table-life.mjs).
 */

import * as THREE from 'three/webgpu';

import { LEVEL_HEIGHT, PALETTE, TABLE_CATALOGUE } from './layout.mjs';
import { MATERIALS as LX } from './materials.mjs';
import { TABLE_TOP_Y, tableTop } from './seat-layout.mjs';
import { lathe } from './shapes.mjs';

const standard = (options) => new THREE.MeshStandardMaterial(options);
/** Matériaux partagés par toute la vaisselle. */
const MAT = {
  charger: LX.brass,
  plate: standard({ color: 0xf6f3ec, roughness: 0.28 }),
  napkin: standard({ color: 0x6b1f24, roughness: 0.95 }),
  steel: standard({ color: 0xd7dbde, roughness: 0.22, metalness: 1 }),
  wine: standard({
    color: 0xe4eef0,
    roughness: 0.05,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
  }),
  votive: standard({ color: 0xd99a4e, roughness: 0.1, transparent: true, opacity: 0.55, depthWrite: false }),
  wax: standard({ color: PALETTE.CREAM, roughness: 0.6 }),
  stem: standard({ color: 0x3f6a32, roughness: 0.8 }),
  bloom: standard({ color: 0xffffff, roughness: 0.6 }),
  flame: new THREE.MeshBasicMaterial({ color: 0xffa24d }),
};
// Repère pour src/render/flames.mjs : en WebGPU, ce matériau est remplacé par la flamme WGSL.
MAT.flame.userData.flame = true;

/** Géométries partagées : profils tournés pour l'assiette, le verre à pied et le vase. */
const GEO = {
  charger: new THREE.CylinderGeometry(0.155, 0.155, 0.006, 40),
  // Du bord vers le centre : LatheGeometry oriente alors la face visible (et sa normale) vers le haut.
  plate: lathe([0.13, 0.016, 0.124, 0.013, 0.1, 0.006, 0.08, 0.002, 0, 0.002], 36),
  napkin: new THREE.BoxGeometry(0.075, 0.012, 0.15),
  fork: new THREE.BoxGeometry(0.014, 0.004, 0.18),
  knife: new THREE.BoxGeometry(0.016, 0.004, 0.2),
  wine: lathe(
    [
      0, 0, 0.032, 0, 0.032, 0.003, 0.004, 0.007, 0.004, 0.09, 0.014, 0.1, 0.032, 0.125, 0.037, 0.16, 0.033,
      0.2,
    ],
    18
  ),
  tumbler: new THREE.CylinderGeometry(0.034, 0.03, 0.1, 16, 1, true),
  votive: new THREE.CylinderGeometry(0.036, 0.036, 0.075, 16, 1, true),
  wax: new THREE.CylinderGeometry(0.026, 0.026, 0.04, 14),
  flame: new THREE.ConeGeometry(0.012, 0.035, 8),
  vase: lathe([0, 0, 0.022, 0, 0.024, 0.02, 0.016, 0.1, 0.012, 0.13], 14),
  stalk: new THREE.CylinderGeometry(0.003, 0.003, 0.16, 5),
  bloom: new THREE.SphereGeometry(0.026, 10, 8),
};
/** Pièces qui partagent le matériau d'une autre. */
const SHARED = { fork: 'steel', knife: 'steel', tumbler: 'wine', vase: 'wine', stalk: 'stem' };
const BLOOMS = [0xa3202c, 0xf2ece2, 0xd98a9a];

/**
 * Places autour d'une table : centre de l'assiette, direction vers le centre (le convive y fait face).
 * @param {{ capacity: number, shape: string }} entry Entrée du plan de salle.
 * @returns {Array<{ px: number, pz: number, ix: number, iz: number, limitX?: number }>} Couverts dans le
 *   repère de la table ; `limitX` borne la serviette au plateau des tables rectangulaires.
 */
export function coverLayout(entry) {
  const { capacity, shape } = entry;
  if (shape === 'rect') {
    const halfLength = capacity >= 6 ? 1.0 : 0.8;
    const perSide = Math.max(1, Math.ceil(capacity / 2));
    const spacing = perSide > 1 ? (halfLength * 2 - 0.4) / (perSide - 1) : 0;
    const seats = [];
    for (let i = 0; i < perSide; i += 1) {
      for (const side of [1, -1]) {
        if (seats.length >= capacity) break;
        const px = perSide > 1 ? -halfLength + 0.2 + i * spacing : 0;
        seats.push({ px, pz: side * 0.27, ix: 0, iz: -side, limitX: halfLength - 0.045 });
      }
    }
    return seats;
  }
  const radius = tableTop(entry).halfLength - 0.18;
  return Array.from({ length: capacity }, (_, i) => {
    const angle = Math.PI / capacity + (i / capacity) * Math.PI * 2;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return { px: c * radius, pz: s * radius, ix: -c, iz: -s };
  });
}

/**
 * Photophore et soliflore : au centre d'une table de deux, sinon entre deux couverts (le centre des
 * grandes tables accueille la paella partagée et ses accompagnements).
 * @param {{ capacity: number, shape: string }} entry Entrée du plan.
 * @returns {{ candle: number[], vase: number[]|null }} Positions [x, z] dans le repère de la table.
 */
export function centrepieces(entry) {
  const { isRect, halfLength } = tableTop(entry);
  if (isRect) return { candle: [halfLength - 0.15, 0], vase: [-halfLength + 0.15, 0] };
  if (entry.capacity <= 2) return { candle: [0, 0], vase: null };
  return { candle: [halfLength * 0.5, 0], vase: [-halfLength * 0.5, 0] };
}

/** Collecte les poses d'une pièce, puis la construit en un seul maillage instancié. */
function createBatches() {
  const batches = new Map();
  const local = new THREE.Object3D();
  return {
    add(key, frame, [x, y, z], yaw = 0, tilt = 0) {
      local.position.set(x, y, z);
      local.rotation.set(tilt, yaw, 0);
      local.updateMatrix();
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(local.matrix.clone().premultiply(frame));
    },
    build(group) {
      for (const [key, matrices] of batches) {
        const mesh = new THREE.InstancedMesh(GEO[key], MAT[SHARED[key] ?? key], matrices.length);
        matrices.forEach((matrix, i) => {
          mesh.setMatrixAt(i, matrix);
          if (key === 'bloom') mesh.setColorAt(i, new THREE.Color(BLOOMS[i % BLOOMS.length]));
        });
        mesh.name = `tableware-${key}`;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    },
  };
}

/** Dresse un couvert : présentation, assiette, serviette, fourchette, couteau, verres. */
function setCover(batches, frame, { px, pz, ix, iz, limitX = Infinity }) {
  const yaw = Math.atan2(ix, iz);
  const [lx, lz] = [iz, -ix]; // main gauche du convive
  const at = (left, ahead, y) => [px + lx * left + ix * ahead, TABLE_TOP_Y + y, pz + lz * left + iz * ahead];
  batches.add('charger', frame, at(0, 0, 0.003));
  batches.add('plate', frame, at(0, 0, 0.006));
  const napkin = at(0.21, 0, 0.006);
  napkin[0] = Math.max(-limitX, Math.min(limitX, napkin[0]));
  batches.add('napkin', frame, napkin, yaw);
  batches.add('fork', frame, at(0.165, 0, 0.002), yaw);
  batches.add('knife', frame, at(-0.165, 0, 0.002), yaw);
  batches.add('wine', frame, at(-0.09, 0.17, 0), yaw);
  batches.add('tumbler', frame, at(-0.17, 0.12, 0.05), yaw);
}

/**
 * Crée la vaisselle de toutes les tables du plan.
 * @returns {THREE.Group} Pièces instanciées et flammes des photophores (une par table).
 */
export function createTableware() {
  const tableware = new THREE.Group();
  tableware.name = 'tableware';
  const batches = createBatches();
  const frame = new THREE.Matrix4();
  const place = new THREE.Object3D();
  TABLE_CATALOGUE.forEach((entry) => {
    place.position.set(entry.x, LEVEL_HEIGHT[entry.level], entry.z);
    place.rotation.set(0, entry.rotation, 0);
    place.updateMatrix();
    frame.copy(place.matrix);
    coverLayout(entry).forEach((cover) => setCover(batches, frame, cover));

    const { candle, vase } = centrepieces(entry);
    batches.add('votive', frame, [candle[0], TABLE_TOP_Y + 0.0375, candle[1]]);
    batches.add('wax', frame, [candle[0], TABLE_TOP_Y + 0.02, candle[1]]);
    const flame = new THREE.Mesh(GEO.flame, MAT.flame);
    flame.position.set(candle[0], TABLE_TOP_Y + 0.058, candle[1]).applyMatrix4(frame);
    tableware.add(flame);
    if (vase) {
      batches.add('vase', frame, [vase[0], TABLE_TOP_Y, vase[1]]);
      batches.add('stalk', frame, [vase[0], TABLE_TOP_Y + 0.15, vase[1]]);
      batches.add('bloom', frame, [vase[0], TABLE_TOP_Y + 0.235, vase[1]]);
    }
  });
  batches.build(tableware);
  return tableware;
}
