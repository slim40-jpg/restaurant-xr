/**
 * @file    src/xr/menu-layer.mjs
 * @brief   Ardoise « Ce soir » de l'accueil, rendue comme couche de composition WebXR (layers).
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    `renderer.xr.createQuadLayer` + `renderLayers()` à chaque image : si la session accorde
 *          `layers`, le casque compose l'ardoise directement (texte net, sans rééchantillonnage) ;
 *          sinon Three.js la rend dans une texture sur le même plan. Le contenu suit les réservations.
 */

import * as THREE from 'three/webgpu';

import { TABLE_STATUS } from '../config/constants.mjs';
import { ROOM_ANCHORS } from '../world/layout.mjs';

const PIXELS = Object.freeze({ width: 1024, height: 576 });
/** Près de l'accueil, tournée vers la porte : premier objet lu en entrant. */
const { x: BOARD_X, z: BOARD_Z, yaw: BOARD_YAW } = ROOM_ANCHORS.menuBoard;
const PLACEMENT = Object.freeze({ x: BOARD_X, y: 1.55, z: BOARD_Z, width: 1.1, height: 0.62 });
const SPECIALS = Object.freeze(['Croquetas de jamón', 'Pulpo a la gallega', 'Crema catalana']);

/**
 * Texte de l'ardoise à partir de l'état des tables.
 * @param {Array<{ status: string }>} tables Tables.
 * @returns {{ title: string, lines: string[] }} Contenu.
 */
export function boardContent(tables) {
  const count = (status) => tables.filter((t) => t.status === status).length;
  const free = count(TABLE_STATUS.AVAILABLE);
  return {
    title: 'Ce soir à El Nacional',
    lines: [
      free > 0
        ? `${free} table${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''} — visez, réservez`
        : 'Complet ce soir',
      `${count(TABLE_STATUS.OCCUPIED)} tables en service · ${count(TABLE_STATUS.RESERVED)} réservées`,
      ...SPECIALS.map((dish) => `· ${dish}`),
    ],
  };
}

/**
 * Dessine l'ardoise dans un canvas.
 * @param {HTMLCanvasElement} canvas Canvas cible.
 * @param {{ title: string, lines: string[] }} content Contenu.
 * @returns {void}
 */
function paint(canvas, { title, lines }) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1d2a24';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, canvas.width - 14, canvas.height - 14);
  ctx.fillStyle = '#f3e7c9';
  ctx.font = '600 64px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, canvas.width / 2, 104);
  ctx.font = '46px Georgia, serif';
  ctx.textAlign = 'left';
  lines.forEach((line, i) => {
    ctx.fillStyle = i < 2 ? '#ffd58a' : '#f3e7c9';
    ctx.fillText(line, 60, 192 + i * 72);
  });
}

/**
 * Crée l'ardoise en couche XR.
 * @param {{ renderer: object, parent: THREE.Object3D, getTables: () => Array<{ status: string }> }} deps
 *   Renderer (gestionnaire XR), parent dans la scène (repère du restaurant) et tables.
 * @returns {{ object3D: THREE.Mesh, refresh: () => void, render: () => void }} Couche ; `render` est
 *   appelé à chaque image avant `renderer.render`.
 */
export function createMenuLayer({ renderer, parent, getTables }) {
  const canvas = document.createElement('canvas');
  canvas.width = PIXELS.width;
  canvas.height = PIXELS.height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  // Scène propre à la couche : un plan qui remplit exactement la caméra orthographique.
  const layerScene = new THREE.Scene();
  const layerCamera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 1);
  layerCamera.position.z = 0.5;
  layerScene.add(
    new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture }))
  );

  const plane = renderer.xr.createQuadLayer(
    PLACEMENT.width,
    PLACEMENT.height,
    new THREE.Vector3(PLACEMENT.x, PLACEMENT.y, PLACEMENT.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), BOARD_YAW),
    PIXELS.width,
    PIXELS.height,
    () => renderer.render(layerScene, layerCamera)
  );
  plane.name = 'menu-board-layer';
  parent.add(plane);

  // Le pied de l'ardoise, en vrai maillage : la couche n'est que la surface d'affichage.
  const easel = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, PLACEMENT.y - PLACEMENT.height / 2, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 0.8 })
  );
  easel.position.set(PLACEMENT.x, (PLACEMENT.y - PLACEMENT.height / 2) / 2, PLACEMENT.z);
  easel.rotation.y = BOARD_YAW;
  easel.translateZ(-0.03);
  parent.add(easel);

  let dirty = true;
  return {
    object3D: plane,
    refresh() {
      paint(canvas, boardContent(getTables()));
      texture.needsUpdate = true;
      dirty = true;
    },
    render() {
      // En session, la couche doit être fournie à chaque image ; à l'écran, seulement si elle a changé.
      if (!renderer.xr.isPresenting && !dirty) return;
      renderer.xr.renderLayers();
      dirty = false;
    },
  };
}
