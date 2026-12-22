/**
 * @file    src/world/shapes.mjs
 * @brief   Formes douces partagées : boîtes à arêtes arrondies, dalles à angles ronds, tubes de laiton.
 * @author  Wassim Hajji
 * @date    2026-12-18
 * @role    Supprime l'effet « cube » : aucune arête vive dans le décor, chaque arête accroche la lumière.
 */

import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Rayon d'arrondi maximal (m) : au-delà, un meuble se lit comme un galet. */
const MAX_RADIUS = 0.045;

/** Cache des géométries : une seule instance par jeu de dimensions. */
const CACHE = new Map();

/**
 * Boîte à arêtes arrondies, mise en cache par dimensions (arrondies au millimètre).
 * Le rayon suit la plus petite dimension : un plateau de 6 cm reste net, un mur reste droit.
 * @param {number} w Largeur (X).
 * @param {number} h Hauteur (Y).
 * @param {number} d Profondeur (Z).
 * @returns {THREE.BufferGeometry} Géométrie partagée, à ne pas modifier.
 */
export function softBox(w, h, d) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  let geometry = CACHE.get(key);
  if (!geometry) {
    const radius = Math.min(MAX_RADIUS, Math.min(w, h, d) * 0.22);
    geometry = new RoundedBoxGeometry(w, h, d, 2, radius);
    CACHE.set(key, geometry);
  }
  return geometry;
}

/**
 * Ajoute une boîte douce positionnée à un parent.
 * @param {THREE.Object3D} parent Groupe porteur.
 * @param {THREE.Material} material Matériau.
 * @param {number} w Largeur.
 * @param {number} h Hauteur.
 * @param {number} d Profondeur.
 * @param {number} x Position X.
 * @param {number} y Position Y.
 * @param {number} z Position Z.
 * @returns {THREE.Mesh} Maillage ajouté.
 */
export function addSoftBox(parent, material, w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(softBox(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Contour de rectangle à angles ronds, centré sur l'origine.
 * @param {number} w Largeur.
 * @param {number} d Profondeur.
 * @param {number} r Rayon des angles (borné à la demi-profondeur).
 * @returns {THREE.Shape} Contour fermé.
 */
export function roundedRect(w, d, r) {
  const radius = Math.min(r, d / 2, w / 2);
  const x = -w / 2;
  const y = -d / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + w - radius, y);
  shape.absarc(x + w - radius, y + radius, radius, -Math.PI / 2, 0, false);
  shape.lineTo(x + w, y + d - radius);
  shape.absarc(x + w - radius, y + d - radius, radius, 0, Math.PI / 2, false);
  shape.lineTo(x + radius, y + d);
  shape.absarc(x + radius, y + d - radius, radius, Math.PI / 2, Math.PI, false);
  shape.lineTo(x, y + radius);
  shape.absarc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5, false);
  return shape;
}

/**
 * Dalle extrudée à angles ronds et chant biseauté (plateau de bar, comptoir, socle).
 * La géométrie est couchée : son épaisseur suit Y, sa base est à y = 0.
 * @param {number} w Largeur (X).
 * @param {number} d Profondeur (Z).
 * @param {number} h Épaisseur (Y).
 * @param {number} [r=0.3] Rayon des angles.
 * @returns {THREE.BufferGeometry} Géométrie prête à poser.
 */
export function roundedSlab(w, d, h, r = 0.3) {
  const bevel = Math.min(0.015, h * 0.3);
  const geometry = new THREE.ExtrudeGeometry(roundedRect(w - bevel * 2, d - bevel * 2, r), {
    depth: Math.max(0.001, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 18,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bevel, 0);
  // UV en mètres : les textures répétées (marbre, cannelures) gardent leur échelle.
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / d + 0.5);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Tube suivant le contour d'un rectangle arrondi (repose-pied, main courante).
 * @param {number} w Largeur du contour.
 * @param {number} d Profondeur du contour.
 * @param {number} r Rayon des angles.
 * @param {number} [thickness=0.022] Rayon du tube.
 * @returns {THREE.BufferGeometry} Tube fermé, couché dans le plan XZ.
 */
export function railLoop(w, d, r, thickness = 0.022) {
  const points = roundedRect(w, d, r)
    .getSpacedPoints(96)
    .map((p) => new THREE.Vector3(p.x, 0, -p.y));
  const curve = new THREE.CatmullRomCurve3(points, true);
  return new THREE.TubeGeometry(curve, 160, thickness, 8, true);
}

/**
 * Solide de révolution à partir d'un profil à plat [r0, y0, r1, y1, …] : assiettes, verres, vases.
 * @param {number[]} flat Couples (rayon, hauteur) du bas vers le haut.
 * @param {number} segments Segments autour de l'axe.
 * @returns {THREE.LatheGeometry} Géométrie tournée autour de Y.
 */
export function lathe(flat, segments) {
  const points = [];
  for (let i = 0; i < flat.length; i += 2) points.push(new THREE.Vector2(flat[i], flat[i + 1]));
  return new THREE.LatheGeometry(points, segments);
}
