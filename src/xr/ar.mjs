/**
 * @file    src/xr/ar.mjs
 * @brief   Mode réalité augmentée.
 * @author  Slim Selmi
 * @date    2026-12-09
 */

import { ARButton } from 'three/addons/webxr/ARButton.js';
import { createArHint } from './ar-hint.mjs';
import { XRFeatures } from './features.mjs';

const MODEL_SCALE = 0.12;
const HINT_TEXT = 'Visez le sol ou une table, puis touchez l’écran pour poser le restaurant.';

export function setupAR({ renderer, scene, restaurant, worldPanel = null, ambientLight = null }) {
  const hint = createArHint(HINT_TEXT);
  
  // Initialize the orchestrator
  const features = new XRFeatures(renderer, scene, ambientLight);

  // 1. Get the session init config from features
  const sessionConfig = features.getSessionInit();
  
  // 2. FORCE the 'webgpu' feature. Three.js WebGPU renderer will crash without this.
  if (!sessionConfig.requiredFeatures.includes('webgpu')) {
    sessionConfig.requiredFeatures.push('webgpu');
  }

  // Create AR button using the updated session init
  const button = ARButton.createButton(renderer, sessionConfig);
  button.style.bottom = '64px';
  document.body.appendChild(button);

  let session = null;
  let placed = false;
  let supported = false;
  let environment = null;
  let previousBackground = scene.background;
  let previousPanel = true;

  function restoreScene() {
    scene.background = previousBackground;
    if (environment) environment.visible = true;
    if (worldPanel) worldPanel.object3D.visible = previousPanel;
    restaurant.scale.setScalar(1);
    restaurant.position.set(0, 0, 0);
    features.onSessionEnd();
  }

  function handleSelect() {
    if (!features.reticle || !features.reticle.visible) return;
    restaurant.position.copy(features.reticle.position);
    placed = true;
    features.reticle.visible = false;
  }

  async function beginSession() {
    session = renderer.xr.getSession();
    if (!session) return;

    placed = false;
    previousBackground = scene.background;
    previousPanel = worldPanel ? worldPanel.object3D.visible : true;
    
    // Hide 3D environment for AR
    scene.background = null;
    environment = restaurant.children.find((child) => child.userData.isEnvironment === true) ?? null;
    if (environment) environment.visible = false;
    if (worldPanel) worldPanel.object3D.visible = false;
    
    restaurant.scale.setScalar(MODEL_SCALE);
    restaurant.position.set(0, 0, 0);
    
    hint.show(HINT_TEXT);
    session.addEventListener('select', handleSelect);

    try {
      // Initialize advanced features
      await features.onSessionStart(session);
      await features.setupHitTest(session);
    } catch (error) {
      console.error('AR Setup failed:', error);
      endSession();
    }
  }

  function handleSessionStart() {
    beginSession().catch((error) => console.error('AR Session error:', error));
  }

  function handleSessionEnd() {
    if (session) session.removeEventListener('select', handleSelect);
    session = null;
    placed = false;
    restoreScene();
    hint.hide();
  }

  function update(frame) {
    if (frame) {
      features.update(frame, renderer.xr.getReferenceSpace());
    }
  }

  function endSession() {
    const active = renderer.xr.getSession() ?? session;
    if (active) active.end().catch((e) => console.error(e));
  }

  function start() {
    if (supported) button.click();
    else hint.show('La réalité augmentée n’est pas disponible sur cet appareil.');
  }

  function dispose() {
    if (session) restoreScene();
    renderer.xr.removeEventListener('sessionstart', handleSessionStart);
    renderer.xr.removeEventListener('sessionend', handleSessionEnd);
    button.remove();
    hint.remove();
  }

  renderer.xr.addEventListener('sessionstart', handleSessionStart);
  renderer.xr.addEventListener('sessionend', handleSessionEnd);

  if (typeof navigator !== 'undefined' && navigator.xr) {
    navigator.xr.isSessionSupported('immersive-ar')
      .then((value) => (supported = value))
      .catch(() => (supported = false));
  }

  return { button, start, stop: endSession, dispose, isSupported: () => supported, update };
}