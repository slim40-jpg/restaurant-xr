/**
 * @file    src/render/wgsl-library.mjs
 * @brief   Fonctions WGSL écrites à la main, exposées aux graphes TSL via `wgslFn`.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Bibliothèque de shaders de l'équipe : bruit de valeur 3D, flamme vacillante, rampe de
 *          couleur de flamme et turbulence de vapeur. Utilisée par le rendu (flammes) et par le
 *          shader de calcul des particules (vapeur, poussière dans la lumière).
 */

import { wgslFn } from 'three/tsl';

/** Hachage 3D → [0,1) (variante « hash without sine », stable sur GPU mobile). */
export const rxrHash13 = wgslFn(/* wgsl */ `
fn rxrHash13(p: vec3<f32>) -> f32 {
  var q = fract(p * 0.1031);
  q += dot(q, q.zyx + 31.32);
  return fract((q.x + q.y) * q.z);
}
`);

/** Bruit de valeur 3D lissé (interpolation quintique), dans [0,1]. */
export const rxrValueNoise = wgslFn(
  /* wgsl */ `
fn rxrValueNoise(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let n000 = rxrHash13(i);
  let n100 = rxrHash13(i + vec3<f32>(1.0, 0.0, 0.0));
  let n010 = rxrHash13(i + vec3<f32>(0.0, 1.0, 0.0));
  let n110 = rxrHash13(i + vec3<f32>(1.0, 1.0, 0.0));
  let n001 = rxrHash13(i + vec3<f32>(0.0, 0.0, 1.0));
  let n101 = rxrHash13(i + vec3<f32>(1.0, 0.0, 1.0));
  let n011 = rxrHash13(i + vec3<f32>(0.0, 1.0, 1.0));
  let n111 = rxrHash13(i + vec3<f32>(1.0, 1.0, 1.0));
  let x00 = mix(n000, n100, u.x);
  let x10 = mix(n010, n110, u.x);
  let x01 = mix(n001, n101, u.x);
  let x11 = mix(n011, n111, u.x);
  return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z);
}
`,
  [rxrHash13]
);

/**
 * Intensité d'une flamme de bougie à l'instant `t` : somme d'oscillations incommensurables
 * plus un bruit, avec de rares « coups de vent ». `seed` décorrèle les bougies entre elles.
 */
export const rxrFlameFlicker = wgslFn(
  /* wgsl */ `
fn rxrFlameFlicker(t: f32, seed: f32) -> f32 {
  let slow = sin(t * 1.7 + seed * 6.28) * 0.06 + sin(t * 2.9 + seed * 3.1) * 0.05;
  let fast = rxrValueNoise(vec3<f32>(t * 9.0, seed * 17.0, 0.0)) - 0.5;
  let gust = smoothstep(0.82, 1.0, rxrValueNoise(vec3<f32>(t * 0.45, seed * 5.0, 3.0)));
  return clamp(0.88 + slow + fast * 0.22 - gust * 0.35, 0.35, 1.1);
}
`,
  [rxrValueNoise]
);

/** Rampe de couleur : base rouge-orangé, cœur jaune, pointe presque blanche quand `heat` monte. */
export const rxrFlameColor = wgslFn(/* wgsl */ `
fn rxrFlameColor(v: f32, heat: f32) -> vec3<f32> {
  let base = vec3<f32>(1.0, 0.32, 0.06);
  let core = vec3<f32>(1.0, 0.72, 0.25);
  let tip = vec3<f32>(1.0, 0.95, 0.82);
  let a = mix(base, core, smoothstep(0.0, 0.45, v));
  return mix(a, tip, smoothstep(0.5, 1.0, v) * heat) * (1.4 + heat * 1.2);
}
`);

/**
 * Turbulence pseudo-rotationnelle pour la vapeur : différences finies d'un bruit de valeur,
 * croisées pour approcher un champ à divergence faible (la vapeur s'enroule au lieu de « gonfler »).
 */
export const rxrSteamTurbulence = wgslFn(
  /* wgsl */ `
fn rxrSteamTurbulence(p: vec3<f32>, t: f32) -> vec3<f32> {
  let q = p * 2.3 + vec3<f32>(0.0, -t * 0.6, t * 0.15);
  let e = 0.11;
  let nx = rxrValueNoise(q + vec3<f32>(e, 0.0, 0.0)) - rxrValueNoise(q - vec3<f32>(e, 0.0, 0.0));
  let ny = rxrValueNoise(q + vec3<f32>(0.0, e, 0.0)) - rxrValueNoise(q - vec3<f32>(0.0, e, 0.0));
  let nz = rxrValueNoise(q + vec3<f32>(0.0, 0.0, e)) - rxrValueNoise(q - vec3<f32>(0.0, 0.0, e));
  return vec3<f32>(ny - nz, nz - nx, nx - ny) / (2.0 * e);
}
`,
  [rxrValueNoise]
);
