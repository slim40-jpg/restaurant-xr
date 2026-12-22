/**
 * @file    src/world/furniture.mjs
 * @brief   Mobilier luxe : tables en marbre à chant laiton sur pied tulipe, fauteuils-tonneaux en velours.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-11-17
 * @role    Construit chaque table à partir d'une entrée du plan et attache les données de sélection.
 */

import * as THREE from 'three';

import { STATUS_COLORS, TABLE_STATUS } from '../config/constants.mjs';
import { MATERIALS } from './materials.mjs';
import { tableSeats, tableTop } from './seat-layout.mjs';

/** Matériaux partagés : ceux de la bibliothèque du décor (materials.mjs). */
const MAT = {
  top: MATERIALS.calacatta,
  rim: MATERIALS.brass,
  base: MATERIALS.bronze,
  leg: MATERIALS.brassSatin,
};

/** Deux tissus de velours alternés d'une table à l'autre, coques visibles des deux côtés. */
const FABRICS = [MATERIALS.velvetGreen, MATERIALS.velvetRust].map((velvet) => {
  const shell = velvet.clone();
  shell.side = THREE.DoubleSide;
  return { seat: velvet, shell };
});

/** Arc du dossier : 200° centrés derrière l'assise (−Z ; la chaise regarde +Z). */
const BACK_ARC = (200 * Math.PI) / 180;

/** Profil tourné du pied tulipe : base évasée, fût fin, collerette sous le plateau. */
const TULIP = [
  [0.0, 0.0],
  [0.27, 0.0],
  [0.27, 0.015],
  [0.12, 0.06],
  [0.045, 0.2],
  [0.035, 0.45],
  [0.05, 0.65],
  [0.13, 0.72],
  [0.0, 0.72],
].map(([r, y]) => new THREE.Vector2(r, y));

/** Géométries partagées par tout le mobilier. */
const GEO = {
  seat: new THREE.CylinderGeometry(0.235, 0.215, 0.09, 28),
  back: new THREE.CylinderGeometry(0.255, 0.235, 0.32, 28, 1, true, Math.PI - BACK_ARC / 2, BACK_ARC),
  piping: new THREE.TorusGeometry(0.255, 0.011, 6, 28, BACK_ARC),
  leg: new THREE.CylinderGeometry(0.009, 0.015, 0.43, 8),
  tulip: new THREE.LatheGeometry(TULIP, 40),
  rim: new THREE.TorusGeometry(1, 0.012, 8, 64),
};

/**
 * Crée un fauteuil-tonneau en velours : assise ronde, dossier courbe passepoilé de laiton, pieds
 * fuselés. Assise à 0,47 m, comme avant : les convives (people/diners.mjs) s'y assoient sans réglage.
 * @param {number} [fabric=0] Tissu : 0 velours émeraude, 1 velours rouille.
 * @returns {THREE.Group} Chaise positionnée à l'origine, orientée vers +Z.
 */
export function createChair(fabric = 0) {
  const { seat: velvet, shell } = FABRICS[fabric % FABRICS.length];
  const chair = new THREE.Group();
  // Repère pour la foule : un convive s'assoit sur chaque chaise marquée (people/diners.mjs).
  chair.userData.isChair = true;

  const seat = new THREE.Mesh(GEO.seat, velvet);
  seat.position.y = 0.47;
  seat.castShadow = true;
  chair.add(seat);

  const back = new THREE.Mesh(GEO.back, shell);
  back.position.y = 0.67;
  back.castShadow = true;
  chair.add(back);

  // Passepoil de laiton sur l'arête du dossier : TorusGeometry dessine son arc à partir de +X.
  const piping = new THREE.Mesh(GEO.piping, MAT.rim);
  piping.rotation.set(Math.PI / 2, 0, Math.PI / 2 - BACK_ARC / 2 + Math.PI);
  piping.position.y = 0.83;
  chair.add(piping);

  [0.25, 0.75, 1.25, 1.75].forEach((turn) => {
    const a = turn * Math.PI;
    const leg = new THREE.Mesh(GEO.leg, MAT.leg);
    leg.position.set(Math.cos(a) * 0.15, 0.215, Math.sin(a) * 0.15);
    // Légère inclinaison vers l'extérieur : le pied « s'écarte » comme sur un vrai fauteuil.
    leg.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
    chair.add(leg);
  });

  return chair;
}

/**
 * Place sur la banquette : aucun maillage (l'assise est celle de la banquette), mais le même
 * repère `isChair` qu'une chaise, pour que les convives et l'essai de place la trouvent.
 * @returns {THREE.Group} Repère vide orienté vers +Z.
 */
function createBenchSeat() {
  const seat = new THREE.Group();
  seat.userData.isChair = true;
  seat.userData.bench = true;
  return seat;
}

/**
 * Crée une table moderne à partir d'une entrée du plan.
 *
 * Plateau de marbre Calacatta à chant laiton, pied tulipe tourné en bronze noirci.
 * Le marqueur d'état et le contrat `userData` sont conservés à l'identique.
 *
 * @param {{ id: string, x: number, z: number, rotation: number, capacity: number,
 *   shape: string, zone: string, status: string, features: string[] }} entry Entrée du plan.
 * @returns {THREE.Group} Table enrichie de `userData` (isTable, status, id, marker, …).
 */
export function createTable(entry) {
  const { status } = entry;
  const group = new THREE.Group();
  const { isRect, halfLength, halfBreadth } = tableTop(entry);

  const top = isRect
    ? new THREE.Mesh(new THREE.BoxGeometry(halfLength * 2, 0.04, halfBreadth * 2), MAT.top)
    : new THREE.Mesh(new THREE.CylinderGeometry(halfLength, halfLength, 0.04, 40), MAT.top);
  top.position.y = 0.75;
  top.castShadow = true;
  top.receiveShadow = true;
  group.add(top);

  if (isRect) {
    // Chant laiton sur les deux longs côtés, deux pieds tulipe.
    [-1, 1].forEach((side) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(halfLength * 2, 0.012, 0.014), MAT.rim);
      strip.position.set(0, 0.75, side * (halfBreadth - 0.005));
      group.add(strip);
    });
    [-halfLength * 0.62, halfLength * 0.62].forEach((px) => {
      const foot = new THREE.Mesh(GEO.tulip, MAT.base);
      foot.position.set(px, 0, 0);
      foot.castShadow = true;
      group.add(foot);
    });
  } else {
    // Chant laiton : anneau fin au bord du plateau.
    const rim = new THREE.Mesh(GEO.rim, MAT.rim);
    rim.scale.setScalar(halfLength);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.75;
    group.add(rim);

    const foot = new THREE.Mesh(GEO.tulip, MAT.base);
    foot.scale.setScalar(halfLength >= 0.7 ? 1.25 : 1);
    foot.scale.y = 1;
    foot.castShadow = true;
    group.add(foot);
  }

  const color = STATUS_COLORS[status] ?? STATUS_COLORS[TABLE_STATUS.UNAVAILABLE];
  const markerMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7 });
  // Petit cristal effilé au-dessus du photophore : lisible de loin, sans faire « abat-jour » rouge.
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), markerMat);
  marker.scale.y = 1.6;
  marker.position.y = 1.05;
  group.add(marker);

  // Le tissu alterne d'une table à l'autre (dérivé de l'identifiant : stable entre les visites).
  const fabric = Number(String(entry.id).replace(/\D/g, '')) || 0;
  for (const { x, z, ry, bench } of tableSeats(entry)) {
    const seat = bench ? createBenchSeat() : createChair(fabric);
    seat.position.set(x, 0, z);
    seat.rotation.y = ry;
    group.add(seat);
  }

  group.position.set(entry.x, 0, entry.z);
  group.rotation.y = entry.rotation;
  group.userData = { ...entry, isTable: true, marker };
  return group;
}
