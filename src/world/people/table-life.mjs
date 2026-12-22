/**
 * @file    src/world/people/table-life.mjs
 * @brief   Habillage d'une table selon son statut : plats et vin si occupée, chevalet si réservée.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Rend le statut lisible sans légende : on voit qu'une table mange, ou qu'elle attend quelqu'un.
 */

import * as THREE from 'three';

import { TABLE_TOP_Y } from '../seat-layout.mjs';
import { createRng, hashString, pick } from './rng.mjs';

/** Dessus du plateau : à 0,80 m, plats et bouteilles flottaient 3 cm au-dessus de la table. */
const TOP_Y = TABLE_TOP_Y;

const MAT = {
  pan: new THREE.MeshStandardMaterial({ color: 0x2b2b2e, metalness: 0.7, roughness: 0.4 }),
  rice: new THREE.MeshStandardMaterial({ color: 0xd99a2b, roughness: 0.85 }),
  inkRice: new THREE.MeshStandardMaterial({ color: 0x1c1a1c, roughness: 0.7 }),
  prawn: new THREE.MeshStandardMaterial({ color: 0xe0623a, roughness: 0.6 }),
  green: new THREE.MeshStandardMaterial({ color: 0x4f7a2a, roughness: 0.8 }),
  bread: new THREE.MeshStandardMaterial({ color: 0xc8904a, roughness: 0.9 }),
  basket: new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.95 }),
  bottle: new THREE.MeshStandardMaterial({ color: 0x1f3a22, metalness: 0.2, roughness: 0.2 }),
  label: new THREE.MeshStandardMaterial({ color: 0xece0cb, roughness: 0.8 }),
  ham: new THREE.MeshStandardMaterial({ color: 0xa8333a, roughness: 0.7 }),
  board: new THREE.MeshStandardMaterial({ color: 0x9a6a3a, roughness: 0.8 }),
  tapa: [0xd4a84a, 0x9b3b2a, 0x6c8a3a, 0xe2d2b0].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 })
  ),
};

const GEO = {
  pan: new THREE.CylinderGeometry(0.2, 0.18, 0.03, 24),
  rice: new THREE.CylinderGeometry(0.18, 0.18, 0.012, 24),
  prawn: new THREE.CapsuleGeometry(0.012, 0.04, 3, 6),
  pea: new THREE.SphereGeometry(0.012, 6, 4),
  bottle: new THREE.CylinderGeometry(0.037, 0.04, 0.24, 10),
  neck: new THREE.CylinderGeometry(0.014, 0.018, 0.1, 8),
  label: new THREE.CylinderGeometry(0.041, 0.041, 0.07, 10, 1, true),
  basket: new THREE.CylinderGeometry(0.09, 0.07, 0.06, 12),
  bread: new THREE.SphereGeometry(0.045, 8, 6),
  board: new THREE.BoxGeometry(0.32, 0.02, 0.18),
  slice: new THREE.BoxGeometry(0.07, 0.006, 0.04),
  tapa: new THREE.SphereGeometry(0.05, 8, 6),
};

const mesh = (geo, mat, x, y, z) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
};

/** Paella ou arroz negro partagé, avec crevettes et petits pois. */
function addSharedDish(group, rng) {
  const dish = new THREE.Group();
  dish.add(mesh(GEO.pan, MAT.pan, 0, TOP_Y + 0.015, 0));
  dish.add(mesh(GEO.rice, rng() < 0.3 ? MAT.inkRice : MAT.rice, 0, TOP_Y + 0.032, 0));
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    const prawn = mesh(GEO.prawn, MAT.prawn, Math.cos(a) * 0.11, TOP_Y + 0.045, Math.sin(a) * 0.11);
    prawn.rotation.set(Math.PI / 2, 0, a);
    dish.add(prawn);
    dish.add(mesh(GEO.pea, MAT.green, Math.cos(a + 0.4) * 0.06, TOP_Y + 0.042, Math.sin(a + 0.4) * 0.06));
  }
  group.add(dish);
}

/** Bouteille de vin, corbeille de pain et planche de jambon. */
function addSides(group, radius) {
  const bottle = new THREE.Group();
  bottle.add(mesh(GEO.bottle, MAT.bottle, 0, 0.12, 0), mesh(GEO.neck, MAT.bottle, 0, 0.29, 0));
  bottle.add(mesh(GEO.label, MAT.label, 0, 0.1, 0));
  bottle.position.set(radius * 0.45, TOP_Y, -radius * 0.3);
  group.add(bottle);

  const basket = mesh(GEO.basket, MAT.basket, -radius * 0.42, TOP_Y + 0.03, radius * 0.3);
  group.add(basket);
  [-0.03, 0.03].forEach((dx) =>
    group.add(mesh(GEO.bread, MAT.bread, -radius * 0.42 + dx, TOP_Y + 0.07, radius * 0.3))
  );

  if (radius >= 0.5) {
    const board = mesh(GEO.board, MAT.board, -radius * 0.35, TOP_Y + 0.01, -radius * 0.4);
    group.add(board);
    for (let i = 0; i < 4; i += 1) {
      group.add(mesh(GEO.slice, MAT.ham, -radius * 0.35 - 0.1 + i * 0.065, TOP_Y + 0.024, -radius * 0.4));
    }
  }
}

/** Une tapa par assiette, devant chaque chaise occupée. */
function addPlates(group, chairs, rng) {
  chairs.forEach((chair) => {
    const forward = chair.rotation.y;
    const inward = 0.55;
    const x = chair.position.x + Math.sin(forward) * inward;
    const z = chair.position.z + Math.cos(forward) * inward;
    // Posée sur l'assiette du couvert (charger + assiette : ~2,2 cm).
    const tapa = mesh(GEO.tapa, pick(rng, MAT.tapa), x, TOP_Y + 0.036, z);
    tapa.scale.set(1, 0.4, 0.8);
    group.add(tapa);
  });
}

/** Chevalet « RESERVADO » dessiné en canvas (texture partagée). */
let reservedTexture = null;
function reservedCard() {
  if (!reservedTexture) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f4ede1';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#8c1f28';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 84);
    ctx.fillStyle = '#8c1f28';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RESERVADO', 128, 50);
    reservedTexture = new THREE.CanvasTexture(canvas);
    reservedTexture.colorSpace = THREE.SRGBColorSpace;
  }
  const material = new THREE.MeshStandardMaterial({
    map: reservedTexture,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  const card = new THREE.Group();
  [-1, 1].forEach((side) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.075), material);
    panel.position.set(0, TOP_Y + 0.035, side * 0.011);
    panel.rotation.set(side * 0.28, side > 0 ? 0 : Math.PI, 0);
    card.add(panel);
  });
  card.position.set(0.08, 0, 0.08);
  return card;
}

/**
 * Pose l'habillage correspondant au statut et retourne une fonction de retrait.
 * @param {import('three').Object3D} table Groupe de table.
 * @param {string} status Statut courant.
 * @param {import('three').Object3D[]} occupiedChairs Chaises où un convive est assis.
 * @returns {() => void} Retire l'habillage.
 */
export function dressTable(table, status, occupiedChairs = []) {
  const group = new THREE.Group();
  group.name = 'table-life';
  const rng = createRng(hashString(`dress-${table.userData.id}`));
  const radius =
    table.userData.shape === 'rect'
      ? 0.5
      : table.userData.capacity >= 6
        ? 0.75
        : table.userData.capacity >= 4
          ? 0.55
          : 0.4;

  if (status === 'occupied') {
    if (radius >= 0.5) addSharedDish(group, rng);
    addSides(group, radius);
    addPlates(group, occupiedChairs, rng);
  } else if (status === 'reserved') {
    group.add(reservedCard());
  }
  table.add(group);
  return () => group.removeFromParent();
}
