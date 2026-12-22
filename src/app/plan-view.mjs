/**
 * @file    src/app/plan-view.mjs
 * @brief   Plan de salle vu du dessus : la caméra monte à la verticale de la nef et de la terrasse,
 *          plafond et suspensions s'effacent, chaque table porte une étiquette à la couleur de son statut.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Toute la salle d'un créneau d'un coup d'œil (libre, occupée, réservée) et la fiche d'une
 *          table en un clic. Reprend la caméra principale (champ étroit, presque orthographique) : la
 *          lumière de l'heure, les convives et le halo restent ceux de la scène. Fermer rend la vue
 *          exacte d'avant.
 */

import * as THREE from 'three';

import { formatSlot } from '../net/slots.mjs';
import { ZONE_LABELS_FR } from '../config/constants.mjs';
import { createPlanOverlay } from '../ui/plan-overlay.mjs';

/** Emprise cadrée : la nef (22 × 14 m) et la terrasse jusqu'à sa dernière table. */
const BOUNDS = Object.freeze({ minX: -11.4, maxX: 11.4, minZ: -7.4, maxZ: 14.9 });
/** Champ vertical (°) : assez étroit pour que les murs se lisent comme sur un plan d'architecte. */
const FOV = 14;
/** Marge autour de l'emprise, pour l'en-tête et la légende. */
const MARGIN = 1.2;
/** Sur écran large, le plan glisse à droite pour laisser le panneau du créneau lisible à gauche. */
const PANEL_SHIFT = 0.09;
/** Tout ce qui commence au-dessus de cette hauteur (m) est masqué : plafond, suspensions, auvent. */
const CUT_HEIGHT = 2.3;
/** Hauteur d'un plateau : c'est là que l'étiquette est épinglée. */
const LABEL_Y = 0.78;
const NO_FOG = 1e5;

const isPerson = (object) => {
  for (let o = object; o; o = o.parent) if (o.userData.isPerson) return true;
  return false;
};

/**
 * Crée la vue en plan (fermée).
 * @param {{ scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: object, tablesGroup: THREE.Group,
 *   toolbar: HTMLElement, slot: () => { date: string, time: string }, onOpenTable: (table: object) => void }} deps
 *   Scène, caméra, groupe des tables, barre où poser le bouton, créneau affiché, ouverture d'une fiche.
 * @returns {{ open: () => void, close: () => void, toggle: () => void, active: () => boolean,
 *   refresh: () => void, update: () => void }} Vue en plan.
 */
export function createPlanView({ scene, camera, renderer, tablesGroup, toolbar, slot, onOpenTable }) {
  const tableData = () => tablesGroup.children.map((child) => child.userData);
  const overlay = createPlanOverlay({
    onPick: (id) => {
      const table = tableData().find((t) => t.id === id);
      if (table) onOpenTable(table);
    },
    onClose: () => close(),
  });

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'plan-toggle';
  button.textContent = '🗺 Plan de salle';
  button.addEventListener('click', () => toggle());
  toolbar.prepend(button);

  let saved = null;
  let hidden = [];
  let fog = null;
  let framedAspect = 0;
  const box = new THREE.Box3();
  const point = new THREE.Vector3();

  function hideOverhead() {
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.visible || !(o.isMesh || o.isPoints || o.isLine || o.isSprite) || isPerson(o)) return;
      box.setFromObject(o);
      if (!box.isEmpty() && box.min.y > CUT_HEIGHT) hidden.push(o);
    });
    hidden.forEach((o) => (o.visible = false));
  }

  /** Cadre l'emprise selon le format de l'écran (cuisine en haut, rue en bas). */
  function frame() {
    const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const width = BOUNDS.maxX - BOUNDS.minX;
    const depth = BOUNDS.maxZ - BOUNDS.minZ;
    const height = Math.max(depth / (2 * t), width / (2 * t * camera.aspect)) * MARGIN;
    const cx = (BOUNDS.minX + BOUNDS.maxX) / 2;
    const cz = (BOUNDS.minZ + BOUNDS.maxZ) / 2;
    const shift = camera.aspect > 1.3 ? PANEL_SHIFT * 2 * height * t * camera.aspect : 0;
    Object.assign(camera, { fov: FOV, near: height - 25, far: height + 25 });
    camera.up.set(0, 0, -1);
    camera.position.set(cx - shift, height, cz);
    camera.lookAt(cx - shift, 0, cz);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    framedAspect = camera.aspect;
    placeLabels();
  }

  function placeLabels() {
    const rect = renderer.domElement.getBoundingClientRect();
    for (const table of tableData()) {
      point.set(table.x, LABEL_Y, table.z).project(camera);
      overlay.place(
        table.id,
        rect.left + ((point.x + 1) / 2) * rect.width,
        rect.top + ((1 - point.y) / 2) * rect.height
      );
    }
  }

  function refresh() {
    if (!saved) return;
    const tables = tableData().map((t) => ({ ...t, zone: ZONE_LABELS_FR[t.zone] ?? 'Salle' }));
    overlay.render(tables, formatSlot(slot()));
    placeLabels();
  }

  function open() {
    if (saved || renderer.xr.isPresenting) return;
    const { fov, near, far } = camera;
    saved = {
      position: camera.position.clone(),
      quaternion: camera.quaternion.clone(),
      up: camera.up.clone(),
    };
    Object.assign(saved, { fov, near, far });
    hideOverhead();
    frame();
    refresh();
    overlay.show();
    document.body.classList.add('is-plan');
  }

  function close() {
    if (!saved) return;
    hidden.forEach((o) => (o.visible = true));
    hidden = [];
    if (scene.fog && fog) Object.assign(scene.fog, fog);
    fog = null;
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    camera.up.copy(saved.up);
    Object.assign(camera, { fov: saved.fov, near: saved.near, far: saved.far });
    camera.updateProjectionMatrix();
    saved = null;
    overlay.hide();
    document.body.classList.remove('is-plan');
  }

  function toggle() {
    if (saved) close();
    else open();
  }

  // En capture : Échap ferme d'abord une fiche ouverte (son propre écouteur), sinon le plan seul,
  // sans que l'essai de place n'y voie aussi un « se lever ».
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.target instanceof HTMLElement && event.target.closest('input, select, textarea')) return;
      if (event.key === 'Escape' && saved && !document.querySelector('.tcard:not([hidden])')) {
        event.stopPropagation();
        close();
      } else if (event.key.toLowerCase() === 'p' && !event.repeat && !event.ctrlKey && !event.metaKey) {
        toggle();
      }
    },
    true
  );
  renderer.xr.addEventListener('sessionstart', close);

  return {
    open,
    close,
    toggle,
    active: () => saved !== null,
    refresh,
    /** Par image : garde le brouillard levé (la lumière de l'heure le réécrit) et suit le format. */
    update() {
      if (!saved) return;
      if (scene.fog && scene.fog.far !== NO_FOG) {
        fog = { near: scene.fog.near, far: scene.fog.far };
        Object.assign(scene.fog, { near: NO_FOG / 2, far: NO_FOG });
      }
      if (camera.aspect !== framedAspect) frame();
    },
  };
}
