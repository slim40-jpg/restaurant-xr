/**
 * @file    src/world/props.mjs
 * @brief   Mobilier fixe du restaurant : bar, banquettes, plantes, lampes, accueil et signalétique.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-11-11
 * @role    Remplit la salle d'objets procéduraux reconnaissables en réutilisant matériaux et géométries.
 */

import * as THREE from 'three';

import { ZONES } from '../config/constants.mjs';
import { BANQUETTE, BAR_STOOLS, INNER_FACE, PLANTS } from './floor-plan.mjs';
import { LEVEL_HEIGHT, PALETTE, ROOM_ANCHORS, ROOM_LAYOUT, TABLE_CATALOGUE } from './layout.mjs';
import { createTableware } from './tableware.mjs';
import { createBarIsland, createBarStool } from './bar-pieces.mjs';
import { MATERIALS as LX, tiled } from './materials.mjs';
import { createPottedPlant } from './plants.mjs';
import { createDomePendant } from './luminaires.mjs';
import { softBox } from './shapes.mjs';

/** Hauteurs de référence du bâtiment, lues par les suspensions. */
const { HEIGHT } = ROOM_LAYOUT;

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
  // Le comptoir enveloppe la colonne de fonte de l'axe : c'est voulu (tests/e2e/layout.spec.mjs).
  counter.userData.wrapsColumn = true;
  parent.add(counter);
  // Étagères murales derrière la colonne, sans la traverser.
  const shelfX = INNER_FACE.x - 0.025;
  addBox(parent, 0.25, 0.05, length - 0.4, MAT.wood, shelfX, 1.7, z);
  addBox(parent, 0.25, 0.05, length - 0.4, MAT.wood, shelfX, 2.2, z);

  for (let i = 0; i < 9; i += 1) {
    const bz = z - 2.0 + i * 0.5;
    addMesh(parent, GEO.bottle, MAT.plantDark, 10.85, 1.9, bz);
    if (i % 2 === 0) addMesh(parent, GEO.bottle, MAT.wine, 10.85, 2.4, bz);
  }

  BAR_STOOLS.forEach(({ x, z: sz }) => {
    addStool(parent, x, sz);
  });
}

/**
 * Banquette capitonnée du mur du fond : elle s'arrête avant la paroi courbe et avant la porte
 * de la cuisine. Assise à 0,47 m, comme les chaises : les convives côté banquette s'y posent.
 */
function createBanquettes(parent) {
  const { minX, maxX, z, seatHeight } = BANQUETTE;
  const length = maxX - minX;
  const centre = (minX + maxX) / 2;
  addBox(parent, length, 0.27, 0.62, MAT.woodDark, centre, 0.135, z + 0.02);
  addBox(parent, length, 0.2, 0.64, MAT.wine, centre, seatHeight - 0.1, z);
  const count = Math.round((length - 0.16) / 0.88);
  const step = (length - 0.16) / count;
  for (let i = 0; i < count; i += 1) {
    const x = minX + 0.08 + step * (i + 0.5);
    const cushion = addBox(parent, step - 0.04, 0.62, 0.16, MAT.wine, x, seatHeight + 0.4, z - 0.18);
    cushion.rotation.x = -0.12;
    addMesh(parent, GEO.button, MAT.brass, x, seatHeight + 0.44, z - 0.09);
  }
  addBox(parent, 0.16, 0.75, 0.7, MAT.woodDark, minX - 0.08, 0.375, z);
  addBox(parent, 0.16, 0.75, 0.7, MAT.woodDark, maxX + 0.08, 0.375, z);
}

/** Plantes en pot du plan (floor-plan.mjs) : devant les parois courbes et à l'accueil. */
function createPlants(parent) {
  PLANTS.forEach(({ x, z, scale, kind, pot }, i) => {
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
    parent.add(createDomePendant({ x: t.x, y: base + 2.25, z: t.z, ceiling: HEIGHT - 0.1 }));
  });
}

/** Applique murale chaude au-dessus de la banquette (celles du mur est sont dans decor.mjs). */
function createSconces(parent) {
  const x = -1.2;
  const z = -6.84;
  addBox(parent, 0.18, 0.26, 0.06, MAT.brass, x, 2.1, z);
  addMesh(parent, GEO.bulb, MAT.bulb, x, 2.12, z + 0.08);
}

/** Borne d'accueil près de l'entrée (le tableau du menu est sur le mur d'entrée, decor.mjs). */
function createAccents(parent) {
  const { x, z } = ROOM_ANCHORS.hostDesk;
  // Pupitre d'accueil : fût cannelé en stade, plateau de marbre, livre de réservations.
  const desk = createBarIsland(1.0, 0.55, { top: LX.calacatta });
  desk.position.set(x, -0.04, z);
  parent.add(desk);
  addBox(parent, 0.34, 0.03, 0.24, MAT.cream, x, 1.065, z - 0.05);
  addMesh(parent, GEO.bulb, MAT.bulb, x + 0.36, 1.12, z - 0.12).scale.set(0.6, 0.9, 0.6);
}

/** Mur du bar : deux tableaux abstraits au-dessus des étagères, entre les colonnes. */
function createWallDecor(parent) {
  const x = INNER_FACE.x;
  [
    { z: 0.75, w: 0.9, h: 0.38, mat: MAT.wine },
    { z: 1.95, w: 0.62, h: 0.38, mat: MAT.plant },
  ].forEach(({ z, w, h, mat }) => {
    addBox(parent, 0.05, h + 0.08, w + 0.08, MAT.woodDark, x, 2.8, z);
    addBox(parent, 0.02, h, w, mat, x - 0.03, 2.8, z);
  });
}

/**
 * Crée le groupe des accessoires fixes de la salle.
 * @returns {THREE.Group} Groupe contenant le bar, les banquettes, les plantes, les lampes et l'accueil.
 */
export function createProps() {
  const props = new THREE.Group();
  props.name = 'props';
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
