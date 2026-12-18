/**
 * @file    src/world/materials.mjs
 * @brief   Bibliothèque unique des matières du décor « brasserie de luxe, le soir ».
 * @author  Wassim Hajji (assisté par Claude) — Monde 3D
 * @date    2026-12-18
 * @role    Avant : treize modules recréaient chacun leur laiton, leur fer, leur bois. Désormais une
 *          seule instance par matière, une palette cohérente (noyer, chêne fumé, laque émeraude,
 *          laiton brossé, bronze noirci, marbres, velours) et des paramètres PBR qui exploitent les
 *          reflets de l'environnement (render/look.mjs).
 */

import * as THREE from 'three/webgpu';

import { flutedTexture, herringboneTexture, marbleTexture } from './luxe-textures.mjs';

/** Palette du décor. Une teinte = une intention, nommée par sa matière. */
export const LUXE = Object.freeze({
  WALNUT: 0x3b2418,
  OAK_SMOKED: 0x6b4a33,
  EMERALD: 0x123a2f,
  EMERALD_DEEP: 0x0b2620,
  CLAY: 0x8e735c,
  IVORY: 0xc9b597,
  BRASS: 0xc9a14a,
  BRONZE: 0x2e241c,
  OXBLOOD: 0x5c1a1f,
  VELVET_GREEN: 0x1d4a3b,
  VELVET_RUST: 0x8c3f26,
  OPAL: 0xfff1d6,
  CANDLE: 0xffb35c,
});

const standard = (params) => new THREE.MeshStandardMaterial(params);

/** Textures partagées (dessinées une seule fois). */
const TEX = {
  floor: herringboneTexture(),
  calacatta: marbleTexture({ base: '#efe9df', vein: '#9c9183', accent: '#b8955a', seed: 5 }),
  nero: marbleTexture({ base: '#121111', vein: '#d9d4cc', accent: '#8a7350', seed: 9 }),
  fluted: flutedTexture(12),
};

/**
 * Matières partagées. Les métaux sont vraiment métalliques (metalness ≥ 0,85) : sans reflets
 * d'environnement ils paraissaient gris, avec ils deviennent du laiton.
 */
export const MATERIALS = {
  floorHerringbone: standard({ map: TEX.floor, roughness: 0.48, metalness: 0 }),
  walnut: standard({ color: LUXE.WALNUT, roughness: 0.42 }),
  oak: standard({ color: LUXE.OAK_SMOKED, roughness: 0.5 }),
  // Cannelures peintes dans la couleur (filtrée par mipmaps) : un relief aussi fin scintillait au loin.
  walnutFluted: standard({ color: 0x5a3a26, map: TEX.fluted, roughness: 0.45 }),
  lacquerEmerald: standard({ color: LUXE.EMERALD, roughness: 0.22, metalness: 0.05 }),
  emeraldFluted: standard({ color: 0x1d5544, map: TEX.fluted, roughness: 0.28 }),
  plasterClay: standard({ color: LUXE.CLAY, roughness: 0.92 }),
  plasterIvory: standard({ color: LUXE.IVORY, roughness: 0.9 }),
  vault: standard({ color: 0x5b4636, roughness: 0.9, side: THREE.DoubleSide }),
  rib: standard({ color: LUXE.BRONZE, roughness: 0.5, metalness: 0.6 }),
  brass: standard({ color: LUXE.BRASS, roughness: 0.3, metalness: 1 }),
  brassSatin: standard({ color: 0xb08a3e, roughness: 0.48, metalness: 1 }),
  bronze: standard({ color: LUXE.BRONZE, roughness: 0.38, metalness: 0.9 }),
  calacatta: standard({ map: TEX.calacatta, roughness: 0.16, metalness: 0 }),
  nero: standard({ map: TEX.nero, roughness: 0.14, metalness: 0 }),
  velvetGreen: new THREE.MeshPhysicalMaterial({
    color: LUXE.VELVET_GREEN,
    roughness: 0.85,
    sheen: 1,
    sheenRoughness: 0.4,
    sheenColor: new THREE.Color(0x6fb39a),
  }),
  velvetRust: new THREE.MeshPhysicalMaterial({
    color: LUXE.VELVET_RUST,
    roughness: 0.85,
    sheen: 1,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(0xf0a070),
  }),
  leatherOxblood: standard({ color: LUXE.OXBLOOD, roughness: 0.55 }),
  smokedGlass: standard({
    color: 0x3a3a38,
    roughness: 0.05,
    metalness: 0.3,
    transparent: true,
    opacity: 0.45,
  }),
  clearGlass: standard({
    color: 0xc8d6dc,
    roughness: 0.04,
    metalness: 0.1,
    transparent: true,
    opacity: 0.22,
  }),
  /** Verre opalin allumé : assez émissif pour passer le seuil du bloom. */
  opal: standard({ color: LUXE.OPAL, emissive: 0xffd39a, emissiveIntensity: 2.4, roughness: 0.4 }),
  /** Filament / ampoule nue : le point le plus brillant de la scène. */
  filament: new THREE.MeshBasicMaterial({ color: 0xffd6a0 }),
};

/**
 * Répète une texture de matière pour une surface donnée (copie : les répétitions diffèrent).
 * @param {THREE.MeshStandardMaterial} material Matière texturée de la bibliothèque.
 * @param {number} repeatX Répétitions horizontales.
 * @param {number} repeatY Répétitions verticales.
 * @returns {THREE.MeshStandardMaterial} Clone dont `map` et `bumpMap` sont répétées.
 */
export function tiled(material, repeatX, repeatY) {
  const copy = material.clone();
  for (const key of ['map', 'bumpMap']) {
    if (!material[key]) continue;
    copy[key] = material[key].clone();
    copy[key].repeat.set(repeatX, repeatY);
    copy[key].needsUpdate = true;
  }
  return copy;
}
