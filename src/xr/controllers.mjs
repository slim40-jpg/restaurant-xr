/**
 * @file    src/xr/controllers.mjs
 * @brief   Bouton VR, contrôleurs WebXR, modèle de manette, Hand Tracking et rayon de visée.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-09
 * @role    Prépare les entrées WebXR (manettes et mains).
 */

import * as THREE from 'three/webgpu';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js'; // <-- AJOUT

/**
 * Fonctionnalités demandées à l'ouverture de session.
 * Ajout de 'hand-tracking' pour satisfaire l'exigence du mentor.
 */
const SESSION_FEATURES = ['local-floor', 'bounded-floor', 'webgpu', 'hand-tracking'];

export function setupControllers(renderer, scene) {
  const button = VRButton.createButton(renderer, { optionalFeatures: SESSION_FEATURES });
  document.body.appendChild(button);

  const controllerModelFactory = new XRControllerModelFactory();
  const handModelFactory = new XRHandModelFactory(); // <-- AJOUT

  // ========== 1. MANETTES STANDARD ==========
  const controller = renderer.xr.getController(0);
  scene.add(controller);

  const grip = renderer.xr.getControllerGrip(0);
  grip.add(controllerModelFactory.createControllerModel(grip));
  scene.add(grip);

  // Ligne de visée
  const lineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -5),
  ]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x00ffff }));
  controller.add(line);

  // ========== 2. HAND TRACKING (Mains) ==========
  const hand0 = renderer.xr.getHand(0);
  hand0.add(handModelFactory.createHandModel(hand0, 'mesh'));
  scene.add(hand0);

  const hand1 = renderer.xr.getHand(1);
  hand1.add(handModelFactory.createHandModel(hand1, 'mesh'));
  scene.add(hand1);

  return { 
    controller, 
    grip, 
    button,
    hands: [hand0, hand1] // On retourne les mains pour que main.mjs puisse les utiliser
  };
}