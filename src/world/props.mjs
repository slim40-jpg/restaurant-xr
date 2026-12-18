/**
 * @file    src/world/props.mjs
 * @brief   Mobilier fixe du restaurant : bar, banquettes, plantes, lampes, accueil et signalétique.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-11-11
 * @role    Remplit la salle d'objets procéduraux reconnaissables en réutilisant matériaux et géométries.
 */

import * as THREE from 'three';

import { ZONES } from '../config/constants.mjs';
import { LEVEL_HEIGHT, LEVELS, PALETTE, ROOM_ANCHORS, ROOM_LAYOUT, TABLE_CATALOGUE } from './layout.mjs';
import { createTableware } from './tableware.mjs';
import { createBarIsland, createBarStool } from './bar-pieces.mjs';
import { MATERIALS as LX, tiled } from './materials.mjs';
import { createPottedPlant } from './plants.mjs';
import { createDomePendant } from './luminaires.mjs';
import { softBox } from './shapes.mjs';

/** Hauteurs de référence du bâtiment, lues par les suspensions. */
const { HEIGHT, GROUND_HEIGHT } = ROOM_LAYOUT;

/** Matériaux partagés des accessoires. */
const MAT = {
  wood: LX.walnut,
  woodDark: LX.walnut,
  wine: LX.velvetRust,
  brass: LX.brass,
  charcoal: LX.bronze,
  plant: new THREE.MeshStandardMaterial({ color: PALETTE.PLANT, roughness: 0.85 }),
  plantDark: new THREE.MeshStandardMaterial({ color: PALETTE.PLANT_DARK, roughness: 0.9 }),
  terracotta: new THREE.MeshStandardMaterial({ color: 0x3b2418, roughness: 0.6 }),
  cream: LX.plasterIvory,
  bulb: LX.opal,
  glow: LX.filament,
};

/** Géométries partagées, instanciées par matériau plutôt que dupliquées par objet. */
const GEO = {
  button: new THREE.SphereGeometry(0.018, 8, 6),
  bottle: new THREE.CylinderGeometry(0.05, 0.06, 0.32, 8),
  wire: new THREE.CylinderGeometry(0.012, 0.012, 0.7, 6),
  bulb: new THREE.SphereGeometry(0.07, 8, 8),
};

/** Ajoute une boîte positionnée à un groupe parent. */
function addBox(parent, w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(softBox(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Ajoute un maillage partagé positionné à un groupe parent. */
function addMesh(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Tabouret de bar tourné vers le comptoir (dosseret côté salle). */
function addStool(parent, x, z) {
  const stool = createBarStool(LX.velvetRust);
  stool.position.set(x, 0, z);
  stool.rotation.y = -Math.PI / 2;
  parent.add(stool);
}

/** Comptoir de bar adossé au mur X = +11, avec étagère à bouteilles et tabourets. */
function createBar(parent) {
  const { counterX, length, z } = ROOM_ANCHORS.bar;
  // Comptoir en stade, tourné d'un quart de tour pour longer le mur.
  const counter = createBarIsland(length, 1.05, {
    top: LX.calacatta,
    body: tiled(LX.emeraldFluted, length * 1.5, 1),
  });
  counter.rotation.y = Math.PI / 2;
  counter.position.set(counterX - 0.05, 0, z);
  parent.add(counter);
  addBox(parent, 0.35, 0.05, length - 0.4, MAT.wood, 10.85, 1.7, z);
  addBox(parent, 0.35, 0.05, length - 0.4, MAT.wood, 10.85, 2.2, z);

  for (let i = 0; i < 9; i += 1) {
    const bz = z - 2.0 + i * 0.5;
    addMesh(parent, GEO.bottle, MAT.plantDark, 10.85, 1.9, bz);
    if (i % 2 === 0) addMesh(parent, GEO.bottle, MAT.wine, 10.85, 2.4, bz);
  }

  [-0.4, 0.6, 2.4, 3.4].forEach((sz) => {
    addStool(parent, 9.4, sz);
  });
}

/** Banquette capitonnée continue le long du mur du fond (Z = −7). */
function createBanquettes(parent) {
  const z = -6.68;
  // Socle en noyer, assise en velours bombée, dossier en coussins capitonnés indépendants.
  addBox(parent, 13.2, 0.2, 0.62, MAT.woodDark, -3.0, 0.1, z + 0.02);
  addBox(parent, 13.2, 0.2, 0.64, MAT.wine, -3.0, 0.32, z);
  for (let i = 0; i < 15; i += 1) {
    const cushion = addBox(parent, 0.84, 0.62, 0.16, MAT.wine, -9.18 + i * 0.88, 0.82, z - 0.24);
    cushion.rotation.x = -0.12;
    addMesh(parent, GEO.button, MAT.brass, -9.18 + i * 0.88, 0.86, z - 0.15);
  }
  addBox(parent, 0.16, 0.7, 0.7, MAT.woodDark, -9.68, 0.35, z);
  addBox(parent, 0.16, 0.7, 0.7, MAT.woodDark, 3.68, 0.35, z);
}

/** Plantes en pot low-poly réparties dans les coins de la salle. */
function createPlants(parent) {
  [
    [-10.3, 6.4, 1.15, 'olive', 'sand'],
    [9.7, 6.2, 1.1, 'fiddle', 'ceramic'],
    [10.2, -6.4, 1.0, 'fiddle', 'brass'],
    [4.3, 6.0, 0.8, 'boxwood', 'brass'],
  ].forEach(([x, z, scale, kind, pot], i) => {
    const plant = createPottedPlant({ kind, scale, seed: i + 3, pot });
    plant.position.set(x, 0, z);
    parent.add(plant);
  });
}

/** Lampes suspendues : le fil part du plafond réel du niveau (6,2 m en double hauteur, 2,95 m sous dalle). */
function createPendants(parent) {
  const litZones = [ZONES.CENTER, ZONES.BANQUETTE, ZONES.BAR, ZONES.MEZZANINE];
  TABLE_CATALOGUE.filter((t) => litZones.includes(t.zone)).forEach((t) => {
    const base = LEVEL_HEIGHT[t.level];
    const ceiling = t.level === LEVELS.MEZZANINE || t.z > -1 ? HEIGHT - 0.1 : GROUND_HEIGHT - 0.05;
    parent.add(createDomePendant({ x: t.x, y: base + 2.25, z: t.z, ceiling }));
  });
}

/** Appliques murales chaudes sur le mur du bar et le mur du fond. */
function createSconces(parent) {
  [
    { x: 10.84, z: -2.0, dx: -0.08, dz: 0 },
    { x: 10.84, z: 4.5, dx: -0.08, dz: 0 },
    { x: -1.2, z: -6.84, dx: 0, dz: 0.08 },
  ].forEach(({ x, z, dx, dz }) => {
    addBox(parent, 0.06, 0.26, 0.18, MAT.brass, x, 2.1, z);
    addMesh(parent, GEO.bulb, MAT.bulb, x + dx, 2.12, z + dz);
  });
}

/** Borne d'accueil, portemanteau et tableau du menu près de l'entrée. */
function createAccents(parent) {
  const { x, z } = ROOM_ANCHORS.hostDesk;
  // Pupitre d'accueil : fût cannelé en stade, plateau de marbre, livre de réservations.
  const desk = createBarIsland(1.0, 0.55, { top: LX.calacatta });
  desk.position.set(x, -0.04, z);
  parent.add(desk);
  addBox(parent, 0.34, 0.03, 0.24, MAT.cream, x, 1.065, z - 0.05);
  addMesh(parent, GEO.bulb, MAT.bulb, x + 0.36, 1.12, z - 0.12).scale.set(0.6, 0.9, 0.6);

  addBox(parent, 0.05, 0.9, 0.7, MAT.brass, 10.9, 1.8, 5.4);
  addBox(parent, 0.02, 0.78, 0.58, MAT.charcoal, 10.86, 1.8, 5.4);
  for (let i = 0; i < 4; i += 1) addBox(parent, 0.01, 0.02, 0.4, MAT.cream, 10.84, 1.98 - i * 0.1, 5.4);
}

/** Mur du bar : tableaux abstraits au-dessus du comptoir et ardoise de menu à côté du bar. */
function createWallDecor(parent) {
  const x = 10.88;
  [
    { z: -0.4, w: 0.9, h: 0.38, mat: MAT.wine },
    { z: 1.9, w: 0.62, h: 0.38, mat: MAT.plant },
  ].forEach(({ z, w, h, mat }) => {
    addBox(parent, 0.05, h + 0.08, w + 0.08, MAT.woodDark, x, 2.8, z);
    addBox(parent, 0.02, h, w, mat, x - 0.03, 2.8, z);
  });
  const slateZ = 4.13;
  addBox(parent, 0.06, 0.95, 0.52, MAT.woodDark, x, 1.8, slateZ);
  addBox(parent, 0.02, 0.83, 0.4, MAT.charcoal, x - 0.035, 1.8, slateZ);
  for (let i = 0; i < 3; i += 1) {
    addBox(parent, 0.01, 0.02, 0.3, MAT.cream, x - 0.05, 2.02 - i * 0.14, slateZ);
  }
}

/**
 * Crée le groupe des accessoires fixes de la salle.
 * @returns {THREE.Group} Groupe contenant le bar, les banquettes, les plantes, les lampes et l'accueil.
 */
export function createProps() {
  const props = new THREE.Group();
  createBar(props);
  createBanquettes(props);
  createPlants(props);
  createPendants(props);
  createSconces(props);
  createAccents(props);
  createWallDecor(props);
  props.add(createTableware());
  return props;
}
