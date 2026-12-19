/**
 * @file    src/world/people/loft.mjs
 * @brief   Outils des corps continus : sections elliptiques lissées, poids de peau, couleurs par sommet.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Un corps = un seul SkinnedMesh. Chaque pièce (buste, bras, tête…) est un « loft » de
 *          sections elliptiques interpolées (Catmull-Rom), peinte par sommet (vêtements) et liée
 *          aux os par des poids qui se fondent aux articulations : plus de membres en bâtons.
 */

import * as THREE from 'three';

/** Matériau unique de toute la foule : la couleur vient des sommets. */
export const PEOPLE_MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });

/** Os du squelette, dans l'ordre des indices de peau. */
export const BONES = Object.freeze(
  'hips spine neck head shoulderL shoulderR elbowL elbowR wristL wristR hipL hipR kneeL kneeR'.split(' ')
);
const BONE_INDEX = Object.freeze(Object.fromEntries(BONES.map((name, i) => [name, i])));

const KEYS = ['y', 'rx', 'rz', 'rb', 'dx', 'dz'];
const catmull = (p0, p1, p2, p3, t) =>
  0.5 *
  (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3);
export const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const full = (k) => ({
  y: k.y,
  rx: k.rx,
  rz: k.rz ?? k.rx,
  rb: k.rb ?? k.rz ?? k.rx,
  dx: k.dx ?? 0,
  dz: k.dz ?? 0,
});

/**
 * Interpole des sections clés en sections rapprochées (courbe douce, rayons jamais négatifs).
 * @param {Array<{ y: number, rx: number, rz?: number, rb?: number, dx?: number, dz?: number }>} keys
 *   Sections clés par `y` croissant : demi-largeur `rx`, demi-profondeur avant `rz` et arrière `rb`.
 * @param {number} step Pas vertical visé (m).
 * @returns {Array<{ y: number, rx: number, rz: number, rb: number, dx: number, dz: number }>} Sections.
 */
export function sampleRows(keys, step) {
  const k = keys.map(full);
  const rows = [];
  for (let i = 0; i < k.length - 1; i += 1) {
    const [a, b, c, d] = [k[Math.max(0, i - 1)], k[i], k[i + 1], k[Math.min(k.length - 1, i + 2)]];
    const n = Math.max(1, Math.ceil(Math.abs(c.y - b.y) / step));
    for (let s = 0; s < n; s += 1) {
      const row = {};
      for (const key of KEYS) row[key] = catmull(a[key], b[key], c[key], d[key], s / n);
      row.rx = Math.max(row.rx, 0.001);
      row.rz = Math.max(row.rz, 0.001);
      row.rb = Math.max(row.rb, 0.001);
      rows.push(row);
    }
  }
  rows.push(k[k.length - 1]);
  return rows;
}

/**
 * Surface fermée passant par des sections elliptiques (avant et arrière de profondeurs distinctes).
 * @param {Parameters<typeof sampleRows>[0]} keys Sections clés.
 * @param {{ segments?: number, step?: number }} [options] Finesse angulaire et verticale.
 * @returns {THREE.BufferGeometry} Géométrie indexée, faces vers l'extérieur.
 */
export function loft(keys, { segments = 22, step = 0.012 } = {}) {
  const rows = sampleRows(keys, step);
  const positions = [];
  for (const r of rows) {
    for (let j = 0; j < segments; j += 1) {
      const t = (j / segments) * Math.PI * 2;
      const sin = Math.sin(t);
      positions.push(r.dx + r.rx * Math.cos(t), r.y, r.dz + (sin >= 0 ? r.rz : r.rb) * sin);
    }
  }
  const [first, last] = [rows[0], rows[rows.length - 1]];
  positions.push(first.dx, first.y, first.dz, last.dx, last.y, last.dz);
  const bottom = rows.length * segments;
  const top = bottom + 1;
  const index = [];
  for (let i = 0; i < rows.length - 1; i += 1) {
    for (let j = 0; j < segments; j += 1) {
      const j1 = (j + 1) % segments;
      const [a, b, c, d] = [
        i * segments + j,
        i * segments + j1,
        (i + 1) * segments + j1,
        (i + 1) * segments + j,
      ];
      index.push(a, c, b, a, d, c);
    }
  }
  const lastRow = (rows.length - 1) * segments;
  for (let j = 0; j < segments; j += 1) {
    const j1 = (j + 1) % segments;
    index.push(bottom, j, j1, top, lastRow + j1, lastRow + j);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  return geometry;
}

/**
 * Ellipsoïde posé et orienté (nez, oreilles, pouces, lèvres…).
 * @param {number[]} radii Demi-axes [x, y, z].
 * @param {number[]} at Centre [x, y, z].
 * @param {number[]} [rot] Rotation Euler XYZ.
 * @param {number} [detail=12] Segments en longitude.
 * @returns {THREE.BufferGeometry} Géométrie indexée sans UV.
 */
export function blob(radii, at, rot = [0, 0, 0], detail = 12) {
  const geometry = new THREE.SphereGeometry(1, detail, Math.max(6, Math.round(detail * 0.7)));
  geometry.scale(radii[0], radii[1], radii[2]);
  geometry.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
  geometry.translate(at[0], at[1], at[2]);
  return geometry;
}

/**
 * Poids d'un membre vertical (en pose de repos) : os du haut vers le bas, fondus entre deux hauteurs.
 * @param {string[]} bones Os du haut vers le bas.
 * @param {Array<[number, number]>} cuts Pour chaque jonction, [haut, bas] de la zone de fondu.
 * @returns {(x: number, y: number, z: number) => Array<[string, number]>} Fonction de poids.
 */
export function ladder(bones, cuts) {
  return (x, y) => {
    for (let i = 0; i < cuts.length; i += 1) {
      const [hi, lo] = cuts[i];
      if (y >= hi) return [[bones[i], 1]];
      if (y > lo) {
        const t = smooth((hi - y) / (hi - lo));
        return [
          [bones[i], 1 - t],
          [bones[i + 1], t],
        ];
      }
    }
    return [[bones[bones.length - 1], 1]];
  };
}

/** Couleurs sRGB déjà converties en linéaire (une conversion par teinte, pas par sommet). */
const LINEAR = new Map();
function linear(hex) {
  let rgb = LINEAR.get(hex);
  if (!rgb) {
    const c = new THREE.Color(hex);
    rgb = [c.r, c.g, c.b];
    LINEAR.set(hex, rgb);
  }
  return rgb;
}

/**
 * Prépare une pièce pour la fusion : normales, couleur par sommet, indices et poids de peau.
 * @param {THREE.BufferGeometry} geometry Pièce, dans le repère du personnage au repos.
 * @param {number|((x: number, y: number, z: number) => number)} paint Couleur sRGB ou peintre.
 * @param {string|((x: number, y: number, z: number) => Array<[string, number]>)} weigh Os ou poids.
 * @returns {THREE.BufferGeometry} La même géométrie, complétée.
 */
export function finish(geometry, paint, weigh) {
  if (geometry.attributes.uv) geometry.deleteAttribute('uv');
  if (geometry.attributes.normal) geometry.deleteAttribute('normal');
  geometry.computeVertexNormals();
  const pos = geometry.attributes.position;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    colors.set(linear(typeof paint === 'number' ? paint : paint(x, y, z)), i * 3);
    const weights = typeof weigh === 'string' ? [[weigh, 1]] : weigh(x, y, z);
    const total = weights.reduce((sum, [, w]) => sum + w, 0) || 1;
    weights.slice(0, 4).forEach(([bone, w], k) => {
      skinIndex[i * 4 + k] = BONE_INDEX[bone];
      skinWeight[i * 4 + k] = w / total;
    });
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  return geometry;
}

/** Mélange deux couleurs sRGB hexadécimales (t = 0 → a, t = 1 → b). */
export function mix(a, b, t) {
  const ca = new THREE.Color(a);
  return ca.lerp(new THREE.Color(b), t).getHex();
}
