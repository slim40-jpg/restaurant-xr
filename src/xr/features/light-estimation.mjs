/**
 * @file    src/xr/features/light-estimation.mjs
 * @brief   Lit la lumière réelle pour éclairer la scène 3D.
 * @author  Slim Selmi
 * @date    2026-12-09
 */

export class LightEstimationFeature {
  constructor(renderer, scene, ambientLight) {
    this.renderer = renderer;
    this.scene = scene;
    this.ambientLight = ambientLight; // Pass your scene's ambient light here
    this.lightProbe = null;
  }

  async onSessionStart(session) {
    if (session.requestLightProbe) {
      try {
        this.lightProbe = await session.requestLightProbe();
        console.log('[XR] Light Estimation initialized.');
      } catch (e) {
        console.warn('[XR] Light Estimation failed:', e);
      }
    }
  }

  update(frame) {
    if (!frame || !this.lightProbe) return;

    const lightEstimate = frame.getLightEstimate(this.lightProbe);
    if (lightEstimate && this.ambientLight) {
      // Real-world intensity is an RGB vector. We average it for Three.js AmbientLight.
      const intensity = lightEstimate.primaryLightIntensity;
      const avgIntensity = (intensity.x + intensity.y + intensity.z) / 3;
      
      // Smoothly interpolate to avoid jitter
      this.ambientLight.intensity = (this.ambientLight.intensity * 0.8) + (avgIntensity * 0.2);
    }
  }
}