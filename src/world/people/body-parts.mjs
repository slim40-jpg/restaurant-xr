/**
 * @file    src/world/people/body-parts.mjs
 * @brief   Géométries des segments du corps, colorées par sommet et fusionnées par segment.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Un segment rigide (tête + cheveux + visage, avant-bras + main…) = un seul maillage :
 *          ~11 appels de dessin par personne au lieu de ~40, avec un unique matériau partagé.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Matériau unique de toute la foule : la couleur vient des sommets. */
export const PEOPLE_MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });

const tmpColor = new THREE.Color();
const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();

/**
 * Prépare une primitive : transformation figée et couleur par sommet.
 * @param {THREE.BufferGeometry} geometry Géométrie source (consommée).
 * @param {number} color Couleur sRGB hexadécimale.
 * @param {{ p?: number[], r?: number[], s?: number[] }} [t] Position, rotation (Euler XYZ), échelle.
 * @returns {THREE.BufferGeometry} Géométrie transformée, prête à fusionner.
 */
export function part(geometry, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) {
  tmpQuat.setFromEuler(tmpEuler.set(r[0], r[1], r[2]));
  tmpMatrix.compose(new THREE.Vector3(...p), tmpQuat, new THREE.Vector3(...s));
  geometry.applyMatrix4(tmpMatrix);
  tmpColor.setHex(color);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/**
 * Fusionne des primitives en un maillage de segment.
 * @param {THREE.BufferGeometry[]} parts Primitives préparées par `part`.
 * @param {boolean} [castShadow=false] Le segment projette-t-il une ombre ?
 * @returns {THREE.Mesh} Maillage du segment.
 */
export function segment(parts, castShadow = false) {
  const mesh = new THREE.Mesh(mergeGeometries(parts, false), PEOPLE_MATERIAL);
  mesh.castShadow = castShadow;
  mesh.userData.isPersonPart = true;
  return mesh;
}

/** Capsule verticale centrée, de rayon `r` et de longueur droite `len`. */
export const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 4, 10);
export const sphere = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
export const cylinder = (rt, rb, h, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
export const boxGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/**
 * Buste en révolution : taille, poitrine, épaules, aplati d'avant en arrière.
 * @param {number} build Carrure (1 = moyenne).
 * @returns {THREE.BufferGeometry} Géométrie du buste, base à y = 0, haut à y = 0,48.
 */
export function torsoGeometry(build) {
  const profile = [
    [0.125, 0],
    [0.14, 0.08],
    [0.155, 0.2],
    [0.178, 0.32],
    [0.19, 0.39],
    [0.15, 0.45],
    [0.05, 0.48],
  ].map(([radius, y]) => new THREE.Vector2(radius * build, y));
  return new THREE.LatheGeometry(profile, 16);
}

/**
 * Chevelure selon le style. Toutes les formes sont exprimées dans le repère de la tête.
 * @param {string} style `short`, `long`, `bun`, `bald`, `curly`, `bob`.
 * @param {number} color Couleur des cheveux.
 * @returns {THREE.BufferGeometry[]} Primitives de la chevelure (vide si chauve).
 */
export function hairParts(style, color) {
  if (style === 'bald') return [];
  const cap = (theta) => new THREE.SphereGeometry(0.114, 16, 10, 0, Math.PI * 2, 0, Math.PI * theta);
  const parts = [part(cap(0.5), color, { p: [0, 0.125, -0.008], r: [-0.35, 0, 0], s: [0.96, 1.06, 1.08] })];
  if (style === 'long') {
    // Mèches dans le dos : ellipsoïde aplati plutôt qu'une boîte (silhouette douce).
    parts.push(part(sphere(0.1, 12, 10), color, { p: [0, 0.02, -0.07], s: [1.05, 1.7, 0.5] }));
  } else if (style === 'bun') {
    parts.push(part(sphere(0.052, 10, 8), color, { p: [0, 0.2, -0.085] }));
  } else if (style === 'bob') {
    parts.push(part(cap(0.62), color, { p: [0, 0.1, -0.01], s: [1.05, 1.0, 1.08] }));
  } else if (style === 'curly') {
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      parts.push(
        part(sphere(0.04, 8, 6), color, { p: [Math.cos(a) * 0.085, 0.19, Math.sin(a) * 0.085 - 0.01] })
      );
    }
  }
  return parts;
}

/**
 * Visage : yeux, sourcils, nez, bouche, oreilles, et accessoires (lunettes, barbe).
 * @param {{ skin: number, hair: number, glasses: boolean, beard: boolean }} look Apparence.
 * @returns {THREE.BufferGeometry[]} Primitives du visage.
 */
export function faceParts(look) {
  const dark = 0x1a1410;
  const parts = [];
  [-1, 1].forEach((side) => {
    parts.push(part(sphere(0.0125, 8, 6), dark, { p: [side * 0.036, 0.128, 0.093] }));
    parts.push(
      part(boxGeo(0.034, 0.007, 0.01), look.hair, {
        p: [side * 0.037, 0.153, 0.094],
        r: [0, 0, side * -0.12],
      })
    );
    parts.push(part(sphere(0.022, 8, 6), look.skin, { p: [side * 0.097, 0.112, 0], s: [0.45, 1, 0.8] }));
  });
  parts.push(
    part(new THREE.ConeGeometry(0.017, 0.045, 8), look.skin, { p: [0, 0.103, 0.104], r: [Math.PI / 2, 0, 0] })
  );
  parts.push(part(boxGeo(0.036, 0.007, 0.01), 0x8a3c34, { p: [0, 0.066, 0.097] }));
  if (look.beard) {
    parts.push(
      part(new THREE.SphereGeometry(0.094, 14, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), look.hair, {
        p: [0, 0.098, 0.006],
        s: [1.0, 0.82, 1.04],
      })
    );
  }
  if (look.glasses) {
    [-1, 1].forEach((side) => {
      parts.push(
        part(new THREE.TorusGeometry(0.021, 0.0035, 6, 14), 0x15151a, { p: [side * 0.036, 0.128, 0.104] })
      );
    });
    parts.push(part(boxGeo(0.03, 0.004, 0.004), 0x15151a, { p: [0, 0.131, 0.106] }));
  }
  return parts;
}

/**
 * Coiffe de fonction : toque de chef ou casquette de portier.
 * @param {string|undefined} hat `toque`, `cap` ou rien.
 * @param {number} color Couleur de la tenue (pour la casquette).
 * @returns {THREE.BufferGeometry[]} Primitives du couvre-chef.
 */
export function hatParts(hat, color) {
  if (hat === 'toque') {
    return [
      part(cylinder(0.1, 0.1, 0.07), 0xf7f6f2, { p: [0, 0.22, -0.005] }),
      part(sphere(0.13, 12, 8), 0xf7f6f2, { p: [0, 0.32, -0.005], s: [1, 0.75, 1] }),
    ];
  }
  if (hat === 'cap') {
    return [
      part(cylinder(0.118, 0.112, 0.07), color, { p: [0, 0.21, -0.005] }),
      part(boxGeo(0.16, 0.012, 0.08), 0x111114, { p: [0, 0.18, 0.11], r: [0.25, 0, 0] }),
      part(boxGeo(0.235, 0.014, 0.01), 0xc9a56b, { p: [0, 0.2, 0.116] }),
    ];
  }
  return [];
}
