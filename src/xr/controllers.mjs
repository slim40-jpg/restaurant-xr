/**
 * @file    src/xr/controllers.mjs
 * @brief   Bouton VR, deux manettes (modèles officiels + rayon), deux mains suivies (modèles maillés).
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Prépare les sources d'entrée WebXR ; leur comportement vit dans vr-input.mjs.
 *          Les mains ne sont modélisées qu'ici (l'ancien HandTrackingFeature les doublait).
 */

import * as THREE from 'three/webgpu';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';

import { dressXrEntry } from '../ui/declutter.mjs';
import { VR_SESSION_INIT } from './session-config.mjs';

/** Couleurs du rayon : neutre, survol d'une table, téléportation. */
export const RAY_COLORS = Object.freeze({ idle: 0x7fd3ff, hover: 0xffc66b, teleport: 0x5ee08a });

/**
 * Crée les entrées XR.
 * @param {THREE.WebGPURenderer} renderer Renderer XR.
 * @param {THREE.Scene} scene Scène (les entrées vivent dans le repère monde).
 * @returns {{ controllers: THREE.Group[], hands: THREE.Group[], rays: THREE.Line[], button: HTMLElement,
 *   sessionInit: XRSessionInit }} Entrées ; `sessionInit` est partagé avec le bouton (voir backend-route).
 */
export function setupControllers(renderer, scene) {
  // VRButton recopie `optionalFeatures` mais garde la référence de `requiredFeatures`.
  const sessionInit = {
    requiredFeatures: [...VR_SESSION_INIT.requiredFeatures],
    optionalFeatures: [...VR_SESSION_INIT.optionalFeatures],
  };
  const button = VRButton.createButton(renderer, sessionInit);
  document.body.appendChild(dressXrEntry(button));

  const controllerModels = new XRControllerModelFactory();
  const handModels = new XRHandModelFactory();
  const rayGeometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -1),
  ]);

  const controllers = [];
  const rays = [];
  const hands = [];

  for (let i = 0; i < 2; i += 1) {
    const controller = renderer.xr.getController(i);
    // La source d'entrée n'est connue qu'à la connexion : on la garde pour l'haptique.
    controller.addEventListener('connected', (event) => (controller.userData.inputSource = event.data));
    controller.addEventListener('disconnected', () => (controller.userData.inputSource = null));
    const ray = new THREE.Line(rayGeometry, new THREE.LineBasicMaterial({ color: RAY_COLORS.idle }));
    ray.scale.z = 5;
    controller.add(ray);
    scene.add(controller);

    const grip = renderer.xr.getControllerGrip(i);
    grip.add(controllerModels.createControllerModel(grip));
    scene.add(grip);

    const hand = renderer.xr.getHand(i);
    hand.add(handModels.createHandModel(hand, 'mesh'));
    hand.addEventListener('connected', (event) => (hand.userData.inputSource = event.data));
    scene.add(hand);

    controllers.push(controller);
    rays.push(ray);
    hands.push(hand);
  }

  return { controllers, hands, rays, button, sessionInit };
}
