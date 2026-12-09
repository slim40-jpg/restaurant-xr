/**
 * @file    src/xr/features/hand-tracking.mjs
 * @brief   Gère le suivi des mains (Hand Tracking).
 * @author  Slim Selmi
 * @date    2026-12-09
 */

import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';

export class HandTrackingFeature {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.handModelFactory = new XRHandModelFactory();
    this.hands = [];
  }

  onSessionStart(session) {
    if (session.enabledFeatures && session.enabledFeatures.includes('hand-tracking')) {
      console.log('[XR] Hand Tracking enabled.');
      this.setupHands();
    } else {
      console.log('[XR] Hand Tracking not available (using controllers).');
    }
  }

  setupHands() {
    for (let i = 0; i < 2; i++) {
      const hand = this.renderer.xr.getHand(i);
      hand.add(this.handModelFactory.createHandModel(hand, 'mesh'));
      this.scene.add(hand);
      this.hands.push(hand);
    }
  }

  onSessionEnd() {
    // Cleanup hands from the scene if necessary
    this.hands.forEach(hand => this.scene.remove(hand));
    this.hands = [];
  }
}