/**
 * @file    src/world/back-rooms.mjs
 * @brief   Pièces visibles par les portes ouvertes : cuisine en inox carrelée, couloir des WC.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Une porte qui s'ouvre doit donner sur quelque chose : passe chaude, étagères et
 *          lampes chauffantes côté cuisine ; vasque, miroir et applique côté toilettes.
 */

import * as THREE from 'three/webgpu';

import { ROOM_LAYOUT } from './layout.mjs';
import { MATERIALS as LX } from './materials.mjs';
import { SERVICE_DOORS } from './service-doors.mjs';
import { addSoftBox } from './shapes.mjs';

const BACK_Z = -ROOM_LAYOUT.DEPTH / 2 - 0.12;
const ROOM_DEPTH = 2.4;
const ROOM_HEIGHT = 2.7;

/**
 * Carrelage dessiné en canvas (métro blanc ou damier noir et blanc).
 * @param {'subway'|'checker'} kind Motif.
 * @returns {THREE.Texture} Texture répétable.
 */
function tileTexture(kind) {
  if (typeof document === 'undefined') return new THREE.Texture();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9aa0a0';
  ctx.fillRect(0, 0, 256, 256);
  if (kind === 'subway') {
    for (let row = 0; row < 8; row += 1) {
      for (let col = -1; col < 4; col += 1) {
        ctx.fillStyle = `hsl(40, 12%, ${90 + ((row * 7 + col * 3) % 5)}%)`;
        ctx.fillRect(col * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 28);
      }
    }
  } else {
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        ctx.fillStyle = (row + col) % 2 ? '#e9e5dc' : '#1b1b1d';
        ctx.fillRect(col * 64 + 1, row * 64 + 1, 62, 62);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

const STEEL = new THREE.MeshStandardMaterial({ color: 0xc9ccce, metalness: 0.85, roughness: 0.32 });

/** Matériau carrelé répété `rx × ry` fois. */
function tiles(kind, rx, ry, roughness = 0.25) {
  const map = tileTexture(kind);
  map.repeat.set(rx, ry);
  return new THREE.MeshStandardMaterial({ map, roughness });
}

/**
 * Coque d'une pièce arrière : sol, plafond, trois murs, ouverte côté salle.
 * @param {THREE.Group} group Groupe porteur.
 * @param {number} x Centre de la baie.
 * @param {number} width Largeur intérieure.
 * @param {THREE.Material} wall Matière des murs.
 * @param {THREE.Material} floor Matière du sol.
 * @returns {number} Profondeur du mur du fond (z).
 */
function shell(group, x, width, wall, floor) {
  const zc = BACK_Z - ROOM_DEPTH / 2;
  const back = BACK_Z - ROOM_DEPTH;
  addSoftBox(group, floor, width, 0.02, ROOM_DEPTH, x, -0.005, zc);
  addSoftBox(group, LX.plasterIvory, width, 0.04, ROOM_DEPTH, x, ROOM_HEIGHT, zc);
  addSoftBox(group, wall, width, ROOM_HEIGHT, 0.04, x, ROOM_HEIGHT / 2, back);
  [-1, 1].forEach((side) =>
    addSoftBox(group, wall, 0.04, ROOM_HEIGHT, ROOM_DEPTH, x + (side * width) / 2, ROOM_HEIGHT / 2, zc)
  );
  return back;
}

/** Cuisine : passe en inox, étagère de casseroles, lampes chauffantes, hotte. */
function kitchen(group, x) {
  const width = 3.0;
  const back = shell(group, x, width, tiles('subway', 6, 5), tiles('checker', 6, 5, 0.5));
  addSoftBox(group, STEEL, width - 0.3, 0.9, 0.7, x, 0.45, back + 0.4);
  addSoftBox(group, STEEL, width - 0.3, 0.04, 0.32, x, 1.65, back + 0.18);
  for (let i = 0; i < 6; i += 1) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.16, 20), STEEL);
    pot.position.set(x - 1.1 + i * 0.44, 1.75, back + 0.18);
    group.add(pot);
  }
  addSoftBox(group, STEEL, width - 0.2, 0.5, 0.8, x, 2.35, back + 0.42);
  // Passe chaude face à la porte, sous trois lampes chauffantes.
  addSoftBox(group, STEEL, 1.6, 0.05, 0.5, x, 1.05, BACK_Z - 0.9);
  for (let i = 0; i < 3; i += 1) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.14, 16, 1, true), LX.brass);
    lamp.position.set(x - 0.5 + i * 0.5, 1.75, BACK_Z - 0.9);
    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(0.1, 16),
      new THREE.MeshBasicMaterial({ color: 0xff7a3a })
    );
    glow.rotation.x = Math.PI / 2;
    glow.position.set(x - 0.5 + i * 0.5, 1.69, BACK_Z - 0.9);
    group.add(lamp, glow);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.02, 24), LX.plasterIvory);
    plate.position.set(x - 0.5 + i * 0.5, 1.09, BACK_Z - 0.9);
    group.add(plate);
  }
  const light = new THREE.PointLight(0xfff0dc, 0, 3.2, 1.6);
  light.position.set(x, 2.3, BACK_Z - 1.3);
  light.userData.spillFor = 'kitchen';
  group.add(light);
}

/** Couloir des WC : damier, vasque sur marbre, miroir rond, applique. */
function restroom(group, x) {
  const width = 1.8;
  const back = shell(group, x, width, LX.lacquerEmerald, tiles('checker', 3, 4, 0.4));
  addSoftBox(group, LX.calacatta, 0.9, 0.08, 0.5, x, 0.86, back + 0.27);
  addSoftBox(group, LX.walnutFluted, 0.84, 0.5, 0.44, x, 0.58, back + 0.25);
  const basin = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    LX.plasterIvory
  );
  basin.scale.y = 0.45;
  basin.position.set(x, 0.98, back + 0.27);
  group.add(basin);
  const mirror = new THREE.Mesh(
    new THREE.CircleGeometry(0.34, 40),
    new THREE.MeshStandardMaterial({ color: 0xb8c2c6, metalness: 1, roughness: 0.05 })
  );
  mirror.position.set(x, 1.6, back + 0.03);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.02, 10, 48), LX.brass);
  frame.position.copy(mirror.position);
  const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), LX.opal);
  sconce.position.set(x, 2.1, back + 0.1);
  group.add(mirror, frame, sconce);
  const light = new THREE.PointLight(0xffd4a0, 0, 2.8, 1.6);
  light.position.set(x, 2.2, BACK_Z - 1.1);
  light.userData.spillFor = 'wc';
  group.add(light);
}

/**
 * Crée les deux pièces arrière derrière le mur du fond.
 * @returns {THREE.Group} Cuisine et WC ; leurs lampes (`userData.spillFor`) s'allument avec la porte.
 */
export function createBackRooms() {
  const group = new THREE.Group();
  group.name = 'back-rooms';
  SERVICE_DOORS.forEach(({ id, x }) => (id === 'kitchen' ? kitchen(group, x) : restroom(group, x)));
  return group;
}
