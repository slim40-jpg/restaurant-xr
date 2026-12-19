/**
 * @file    src/render/glsl-library.mjs
 * @brief   Jumeaux GLSL ES 3.0 des fonctions de wgsl-library.mjs, exposés via `glslFn`.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-19
 * @role    Servent uniquement sur le backend WebGL2 (casque sans XRGPUBinding) : mêmes formules,
 *          mêmes constantes, ligne pour ligne. Le choix est fait par shader-library.mjs.
 */

import { glslFn } from 'three/tsl';

/** Hachage 3D → [0,1) (variante « hash without sine »). */
export const glslHash13 = glslFn(/* glsl */ `
float rxrHash13(vec3 p) {
  vec3 q = fract(p * 0.1031);
  q += dot(q, q.zyx + 31.32);
  return fract((q.x + q.y) * q.z);
}
`);

/** Bruit de valeur 3D lissé (interpolation quintique), dans [0,1]. */
export const glslValueNoise = glslFn(
  /* glsl */ `
float rxrValueNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float x00 = mix(rxrHash13(i), rxrHash13(i + vec3(1.0, 0.0, 0.0)), u.x);
  float x10 = mix(rxrHash13(i + vec3(0.0, 1.0, 0.0)), rxrHash13(i + vec3(1.0, 1.0, 0.0)), u.x);
  float x01 = mix(rxrHash13(i + vec3(0.0, 0.0, 1.0)), rxrHash13(i + vec3(1.0, 0.0, 1.0)), u.x);
  float x11 = mix(rxrHash13(i + vec3(0.0, 1.0, 1.0)), rxrHash13(i + vec3(1.0, 1.0, 1.0)), u.x);
  return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z);
}
`,
  [glslHash13]
);

/** Intensité d'une flamme de bougie à l'instant `t` (voir rxrFlameFlicker en WGSL). */
export const glslFlameFlicker = glslFn(
  /* glsl */ `
float rxrFlameFlicker(float t, float seed) {
  float slow = sin(t * 1.7 + seed * 6.28) * 0.06 + sin(t * 2.9 + seed * 3.1) * 0.05;
  float fast = rxrValueNoise(vec3(t * 9.0, seed * 17.0, 0.0)) - 0.5;
  float gust = smoothstep(0.82, 1.0, rxrValueNoise(vec3(t * 0.45, seed * 5.0, 3.0)));
  return clamp(0.88 + slow + fast * 0.22 - gust * 0.35, 0.35, 1.1);
}
`,
  [glslValueNoise]
);

/** Rampe de couleur de flamme : base rouge-orangé, cœur jaune, pointe presque blanche. */
export const glslFlameColor = glslFn(/* glsl */ `
vec3 rxrFlameColor(float v, float heat) {
  vec3 base = vec3(1.0, 0.32, 0.06);
  vec3 core = vec3(1.0, 0.72, 0.25);
  vec3 tip = vec3(1.0, 0.95, 0.82);
  vec3 a = mix(base, core, smoothstep(0.0, 0.45, v));
  return mix(a, tip, smoothstep(0.5, 1.0, v) * heat) * (1.4 + heat * 1.2);
}
`);

/** Turbulence pseudo-rotationnelle de la vapeur (différences finies croisées d'un bruit). */
export const glslSteamTurbulence = glslFn(
  /* glsl */ `
vec3 rxrSteamTurbulence(vec3 p, float t) {
  vec3 q = p * 2.3 + vec3(0.0, -t * 0.6, t * 0.15);
  float e = 0.11;
  float nx = rxrValueNoise(q + vec3(e, 0.0, 0.0)) - rxrValueNoise(q - vec3(e, 0.0, 0.0));
  float ny = rxrValueNoise(q + vec3(0.0, e, 0.0)) - rxrValueNoise(q - vec3(0.0, e, 0.0));
  float nz = rxrValueNoise(q + vec3(0.0, 0.0, e)) - rxrValueNoise(q - vec3(0.0, 0.0, e));
  return vec3(ny - nz, nz - nx, nx - ny) / (2.0 * e);
}
`,
  [glslValueNoise]
);
