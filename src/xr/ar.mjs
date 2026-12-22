/**
 * @file    src/xr/ar.mjs
 * @brief   Mode réalité augmentée : la salle vivante en maquette posée sur une vraie table.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Orchestration d'une session immersive-ar. Chaque image : hit-test → réticule, ancre →
 *          pose de la maquette, plans détectés → surfaces, profondeur → distance et échelle,
 *          estimation de lumière → éclairage. Une fois posée, toucher une table l'ouvre.
 */

import * as THREE from 'three/webgpu';
import { ARButton } from 'three/addons/webxr/ARButton.js';

import { dressXrEntry } from '../ui/declutter.mjs';
import { createArHint } from './ar-hint.mjs';
import { createDepthProbe, scaleForDistance } from './ar/depth.mjs';
import { createLightEstimation } from './ar/light-estimation.mjs';
import { createPlaneVisualizer } from './ar/planes.mjs';
import { createPlacement } from './ar/placement.mjs';
import { buildArSessionInit, grantedFeatures, sessionModeOf } from './session-config.mjs';
import { pickTableAlongRay } from './table-ray.mjs';

const AIM_TEXT = 'Visez une table ou le sol, puis touchez l’écran pour poser le restaurant.';
const PLACED_TEXT = 'Touchez une table de la maquette pour la réserver.';

/**
 * Formate la distance mesurée pour l'aide à l'écran.
 * @param {number|null} meters Distance en mètres.
 * @returns {string} Suffixe lisible, vide si inconnue.
 */
export function describeDistance(meters) {
  return meters === null || !Number.isFinite(meters)
    ? ''
    : ` Surface à ${meters.toFixed(2).replace('.', ',')} m.`;
}

/**
 * Installe le mode AR.
 * @param {{ renderer: object, scene: THREE.Scene, restaurant: THREE.Object3D, lights: object,
 *   getTables: () => object[], onSelectTable: (table: object) => void, hidden?: THREE.Object3D[] }} deps
 *   Dépendances ; `hidden` liste les objets masqués pendant la session (panneau 3D…).
 * @returns {{ button: HTMLElement, update: (frame: XRFrame|null) => void, isActive: () => boolean }} Mode AR.
 */
export function setupAR({ renderer, scene, restaurant, lights, getTables, onSelectTable, hidden = [] }) {
  const hint = createArHint(AIM_TEXT);
  const placement = createPlacement({ scene, target: restaurant });
  const planes = createPlaneVisualizer({ scene });
  const depth = createDepthProbe();
  const light = createLightEstimation({ scene, lights });

  // Le DOM overlay recouvre tout le document : fiche de table, toasts et bouton « reposer » restent utilisables.
  const sessionInit = buildArSessionInit(document.body);
  const button = ARButton.createButton(renderer, sessionInit);
  button.style.bottom = '64px';
  document.body.appendChild(dressXrEntry(button));

  const replace = document.createElement('button');
  replace.className = 'ar-replace';
  replace.type = 'button';
  replace.textContent = 'Reposer la maquette';
  replace.hidden = true;
  replace.addEventListener('beforexrselect', (event) => event.preventDefault());
  replace.addEventListener('click', () => {
    placement.reset();
    restaurant.visible = false;
    replace.hidden = true;
    planes.setVisible(true);
    hint.show(AIM_TEXT);
  });
  document.body.appendChild(replace);

  let session = null;
  let saved = null;
  let scale = scaleForDistance(null);
  const environment = () =>
    restaurant.children.find((child) => child.userData.isEnvironment === true) ?? null;

  /** Rayon de l'entrée (doigt sur l'écran, main ou manette) exprimé dans le repère du restaurant. */
  function rayInRestaurant(frame, source) {
    const pose = frame?.getPose(source.targetRaySpace, renderer.xr.getReferenceSpace());
    if (!pose) return null;
    const matrix = new THREE.Matrix4().fromArray(pose.transform.matrix);
    const inverse = restaurant.matrixWorld.clone().invert();
    const origin = new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(inverse);
    const direction = new THREE.Vector3(0, 0, -1).transformDirection(matrix).transformDirection(inverse);
    return { origin, direction };
  }

  async function onSelect(event) {
    if (!placement.placed) {
      if (await placement.place()) {
        restaurant.visible = true;
        replace.hidden = false;
        planes.setVisible(false);
        hint.show(`${PLACED_TEXT} (${placement.mode === 'anchor' ? 'ancrée' : 'posée'})`);
      }
      return;
    }
    const ray = rayInRestaurant(event.frame, event.inputSource);
    const hit = ray ? pickTableAlongRay(ray, getTables()) : null;
    if (hit) onSelectTable(hit.table);
  }

  async function begin() {
    session = renderer.xr.getSession();
    if (!session || sessionModeOf(session) !== 'immersive-ar') return (session = null);
    const env = environment();
    saved = { background: scene.background, fog: scene.fog, env: env?.visible ?? true };
    scene.background = null;
    scene.fog = null;
    if (env) env.visible = false;
    hidden.forEach((object) => (object.visible = false));
    restaurant.scale.setScalar(scale);
    restaurant.visible = false; // invisible tant qu'elle n'est pas posée sur une surface réelle
    document.body.classList.add('in-ar-mode');
    hint.show(AIM_TEXT);
    session.addEventListener('select', onSelect);
    console.info('[AR] Fonctionnalités accordées :', grantedFeatures(session).join(', ') || 'inconnues');
    try {
      await placement.start(session);
      await light.start(session);
    } catch (error) {
      console.error('[AR] Démarrage impossible :', error);
      hint.show('Le hit-test est indisponible : la réalité augmentée ne peut pas démarrer.');
    }
  }

  function end() {
    if (!session) return;
    session.removeEventListener('select', onSelect);
    session = null;
    placement.stop();
    planes.clear();
    light.stop();
    scene.background = saved.background;
    scene.fog = saved.fog;
    const env = environment();
    if (env) env.visible = saved.env;
    restaurant.scale.setScalar(1);
    restaurant.position.set(0, 0, 0);
    restaurant.rotation.set(0, 0, 0);
    restaurant.visible = true;
    hidden.forEach((object) => (object.visible = true));
    document.body.classList.remove('in-ar-mode');
    replace.hidden = true;
    hint.hide();
  }

  renderer.xr.addEventListener('sessionstart', () => void begin());
  renderer.xr.addEventListener('sessionend', end);

  return {
    button,
    sessionInit,
    isActive: () => session !== null,

    update(frame) {
      if (!session || !frame) return;
      const space = renderer.xr.getReferenceSpace();
      placement.update(frame, space);
      light.update(frame);
      const planeCount = planes.update(frame, space);
      if (placement.placed) return;
      // Avant la pose : la profondeur réelle règle la taille de la maquette et renseigne l'aide.
      const meters = depth.update(frame, space);
      scale = scaleForDistance(meters);
      restaurant.scale.setScalar(scale);
      const planesText = planeCount > 0 ? ` ${planeCount} surface(s) détectée(s).` : '';
      hint.show(AIM_TEXT + describeDistance(meters) + planesText);
    },
  };
}
