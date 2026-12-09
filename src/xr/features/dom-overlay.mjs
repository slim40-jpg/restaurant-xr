/**
 * @file    src/xr/features/dom-overlay.mjs
 * @brief   Gère l'affichage du DOM par-dessus la caméra en AR.
 * @author  Slim Selmi
 * @date    2026-12-09
 */

export class DOMOverlayFeature {
  constructor() {
    this.isActive = false;
  }

  onSessionStart(session) {
    // Check if the browser granted DOM overlay
    if (session.domOverlayState && session.domOverlayState.type) {
      this.isActive = true;
      console.log('[XR] DOM Overlay active:', session.domOverlayState.type);
      // Add the CSS class to make the 3D background transparent
      document.body.classList.add('in-ar-mode');
    } else {
      console.warn('[XR] DOM Overlay not supported by this device.');
    }
  }

  onSessionEnd() {
    this.isActive = false;
    document.body.classList.remove('in-ar-mode');
  }
}