/**
 * @file    src/xr/features.mjs
 * @brief   Orchestrateur des fonctionnalités WebXR avancées.
 * @author  Slim Selmi
 * @date    2026-12-09
 */

import * as THREE from 'three/webgpu';
import { DOMOverlayFeature } from './features/dom-overlay.mjs';
import { LightEstimationFeature } from './features/light-estimation.mjs';
import { HandTrackingFeature } from './features/hand-tracking.mjs';

export class XRFeatures {
  constructor(renderer, scene, ambientLight = null) {
    this.renderer = renderer;
    this.scene = scene;
    
    // Sub-features
    this.domOverlay = new DOMOverlayFeature();
    this.lightEstimation = new LightEstimationFeature(renderer, scene, ambientLight);
    this.handTracking = new HandTrackingFeature(renderer, scene);

    // Hit-test & Anchors state
    this.hitTestSource = null;
    this.hitTestSourceRequested = false;
    this.reticle = null;
    this.anchors = [];
  }

  getSessionInit() {
    return {
      requiredFeatures: ['hit-test', 'anchors'],
      optionalFeatures: [
        'dom-overlay',
        'webgpu',
        'light-estimation',
        'plane-detection',
        'depth-sensing',
        'hand-tracking'
      ],
      domOverlay: { root: document.getElementById('app') }
    };
  }

  async onSessionStart(session) {
    // 1. Initialize Sub-features
    this.domOverlay.onSessionStart(session);
    await this.lightEstimation.onSessionStart(session);
    this.handTracking.onSessionStart(session);

    // 2. Plane Detection check
    if (session.enabledFeatures && session.enabledFeatures.includes('plane-detection')) {
      console.log('[XR] Plane Detection active.');
    }
  }

  async setupHitTest(session) {
    if (this.hitTestSourceRequested) return;
    const viewerSpace = await session.requestReferenceSpace('viewer');
    this.hitTestSource = await session.requestHitTestSource({ space: viewerSpace });
    
    if (!this.reticle) {
      const geometry = new THREE.RingGeometry(0.1, 0.12, 32).rotateX(-Math.PI / 2);
      const material = new THREE.MeshBasicMaterial({ color: 0x22c55e });
      this.reticle = new THREE.Mesh(geometry, material);
      this.reticle.matrixAutoUpdate = false;
      this.reticle.visible = false;
      this.scene.add(this.reticle);
    }
    this.hitTestSourceRequested = true;
  }

  update(frame, referenceSpace) {
    // Update sub-features
    this.lightEstimation.update(frame);

    // Update Hit-test
    if (frame && this.hitTestSource && this.reticle) {
      const hitTestResults = frame.getHitTestResults(this.hitTestSource);
      if (hitTestResults.length > 0) {
        const hit = hitTestResults[0];
        const pose = hit.getPose(referenceSpace);
        if (pose) {
          this.reticle.visible = true;
          this.reticle.matrix.fromArray(pose.transform.matrix);
        }
      } else {
        this.reticle.visible = false;
      }
    }
  }

  onSessionEnd() {
    this.domOverlay.onSessionEnd();
    this.handTracking.onSessionEnd();
    if (this.hitTestSource) {
      this.hitTestSource.cancel();
      this.hitTestSource = null;
      this.hitTestSourceRequested = false;
    }
    if (this.reticle) {
      this.scene.remove(this.reticle);
      this.reticle = null;
    }
  }

  async placeAnchor(hitTestResult, object3D) {
    if (!hitTestResult || !hitTestResult.createAnchor) return;
    try {
      const anchor = await hitTestResult.createAnchor();
      this.anchors.push(anchor);
      console.log('[XR] Anchor created.');
    } catch (e) {
      console.warn('[XR] Failed to create anchor:', e);
    }
  }
}