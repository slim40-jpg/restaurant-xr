/**
 * @file    src/render/particles.mjs
 * @brief   Particules simulées sur GPU (shader de calcul + tampons de stockage) : vapeur et poussière.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Toute la simulation tourne en compute WebGPU : le CPU n'envoie que la liste des
 *          émetteurs (plats chauds des tables occupées). Rendu en sprites instanciés.
 */

import * as THREE from 'three/webgpu';
import {
  Fn,
  If,
  deltaTime,
  float,
  hash,
  instanceIndex,
  instancedArray,
  length,
  smoothstep,
  time,
  uniform,
  uniformArray,
  uv,
  vec3,
  vec4,
} from 'three/tsl';

import { shaderSteamTurbulence } from './shader-library.mjs';

/** Nombre maximal d'émetteurs simultanés (taille du tableau uniforme). */
export const MAX_EMITTERS = 16;

/**
 * Crée un système de particules.
 * @param {{ count?: number, lifetime?: number, rise?: number, spread?: number, size?: [number, number],
 *   opacity?: number, color?: number, turbulence?: number }} [options] Réglages.
 * @returns {{ object3D: THREE.Sprite, compute: object, init: object,
 *   setEmitters: (points: Array<{ x: number, y: number, z: number, strength?: number }>) => void }} Système.
 */
export function createParticleSystem({
  count = 4096,
  lifetime = 3.2,
  rise = 0.28,
  spread = 0.12,
  size = [0.05, 0.32],
  opacity = 0.2,
  color = 0xf3eee6,
  turbulence = 0.55,
} = {}) {
  const positions = instancedArray(count, 'vec4'); // xyz + vie restante (1 → 0, < 0 = inactive)
  const velocities = instancedArray(count, 'vec4'); // xyz + graine
  const emitterValues = Array.from({ length: MAX_EMITTERS }, () => new THREE.Vector4(0, -100, 0, 0));
  const emitters = uniformArray(emitterValues, 'vec4');
  const lifeRate = uniform(1 / lifetime);

  const init = Fn(() => {
    const seed = float(instanceIndex);
    positions.element(instanceIndex).assign(vec4(0, -100, 0, hash(seed.add(11)).negate()));
    velocities.element(instanceIndex).assign(vec4(0, 0, 0, hash(seed.add(29))));
  })().compute(count);

  const compute = Fn(() => {
    const p = positions.element(instanceIndex);
    const v = velocities.element(instanceIndex);
    const emitter = emitters.element(instanceIndex.mod(MAX_EMITTERS));
    const life = p.w.sub(deltaTime.mul(lifeRate)).toVar();

    If(life.lessThan(0), () => {
      // Respawn uniquement si l'émetteur est actif ; sinon la particule reste cachée sous le sol.
      If(emitter.w.greaterThan(0.5), () => {
        const s = float(instanceIndex).add(time.mul(911));
        const jitter = vec3(hash(s).sub(0.5), hash(s.add(1)).mul(0.3), hash(s.add(2)).sub(0.5)).mul(spread);
        p.assign(vec4(emitter.xyz.add(jitter), hash(s.add(3)).mul(0.3).add(0.7)));
        v.xyz.assign(
          vec3(jitter.x.mul(0.6), float(rise).mul(hash(s.add(4)).mul(0.5).add(0.75)), jitter.z.mul(0.6))
        );
      }).Else(() => {
        p.assign(vec4(0, -100, 0, life.max(-1)));
      });
    }).Else(() => {
      const swirl = shaderSteamTurbulence(p.xyz, time.add(v.w.mul(50)));
      v.xyz.addAssign(swirl.mul(turbulence).mul(deltaTime));
      v.xyz.mulAssign(float(1).sub(deltaTime.mul(0.6))); // traînée de l'air
      p.xyz.addAssign(v.xyz.mul(deltaTime));
      p.w.assign(life);
    });
  })().compute(count);

  // Mélange additif : la vapeur et la poussière ne font qu'ajouter de la lumière. En mélange normal,
  // l'opacité était appliquée deux fois et la vapeur assombrissait le décor (fumée grise).
  const material = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const attr = positions.toAttribute();
  const lifeLeft = attr.w.max(0);
  material.positionNode = attr.xyz;
  material.scaleNode = float(size[0]).add(
    float(1)
      .sub(lifeLeft)
      .mul(size[1] - size[0])
  );
  material.colorNode = vec3(new THREE.Color(color));
  const disc = float(1).sub(smoothstep(0.15, 0.5, length(uv().sub(0.5))));
  // Apparition douce, disparition lente : pas de « pop » de sprite.
  material.opacityNode = disc
    .mul(smoothstep(0, 0.15, lifeLeft))
    .mul(
      float(1)
        .sub(smoothstep(0.75, 1, lifeLeft))
        .mul(0.6)
        .add(0.4)
    )
    .mul(opacity);

  const sprite = new THREE.Sprite(material);
  sprite.count = count;
  sprite.frustumCulled = false;
  sprite.name = 'rxr-particles';

  return {
    object3D: sprite,
    init,
    compute,
    setEmitters(points) {
      emitterValues.forEach((value, i) => {
        const point = points[i];
        if (point) value.set(point.x, point.y, point.z, point.strength ?? 1);
        else value.set(0, -100, 0, 0);
      });
    },
  };
}
