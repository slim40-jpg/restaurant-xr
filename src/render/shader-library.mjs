/**
 * @file    src/render/shader-library.mjs
 * @brief   Fonctions de shader de l'équipe, en WGSL sur WebGPU et en GLSL sur le backend WebGL2.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-19
 * @role    Les matériaux sont construits avant que le backend soit connu : chaque appel crée un
 *          nœud qui choisit sa source au moment où le shader est compilé, d'après le backend du
 *          renderer qui le compile. WebGPU (le cas nominal) utilise toujours le WGSL écrit à la main.
 */

import { Node } from 'three/webgpu';
import { nodeObject } from 'three/tsl';

import {
  glslFlameColor,
  glslFlameFlicker,
  glslHash13,
  glslSteamTurbulence,
  glslValueNoise,
} from './glsl-library.mjs';
import {
  rxrFlameColor,
  rxrFlameFlicker,
  rxrHash13,
  rxrSteamTurbulence,
  rxrValueNoise,
} from './wgsl-library.mjs';

/** Appel de fonction dont la source (WGSL ou GLSL) dépend du backend qui compile le shader. */
export class BackendCodeNode extends Node {
  static get type() {
    return 'BackendCodeNode';
  }

  /**
   * @param {Node} wgslCall Appel de la version WGSL.
   * @param {Node} glslCall Appel de la version GLSL (mêmes arguments).
   */
  constructor(wgslCall, glslCall) {
    super();
    this.wgslCall = wgslCall;
    this.glslCall = glslCall;
  }

  /** @param {object} builder NodeBuilder en cours. @returns {Node} L'appel adapté à son backend. */
  pick(builder) {
    return builder.renderer?.backend?.isWebGLBackend === true ? this.glslCall : this.wgslCall;
  }

  getNodeType(builder) {
    return this.pick(builder).getNodeType(builder);
  }

  setup(builder) {
    return this.pick(builder);
  }
}

/**
 * Associe une fonction WGSL et son jumeau GLSL.
 * @param {Function} wgsl Fonction `wgslFn`.
 * @param {Function} glsl Fonction `glslFn` de même signature.
 * @returns {(...args: any[]) => Node} Fonction TSL utilisable comme les deux autres.
 */
export const byBackend =
  (wgsl, glsl) =>
  (...args) =>
    nodeObject(new BackendCodeNode(wgsl(...args), glsl(...args)));

export const shaderHash13 = byBackend(rxrHash13, glslHash13);
export const shaderValueNoise = byBackend(rxrValueNoise, glslValueNoise);
export const shaderFlameFlicker = byBackend(rxrFlameFlicker, glslFlameFlicker);
export const shaderFlameColor = byBackend(rxrFlameColor, glslFlameColor);
export const shaderSteamTurbulence = byBackend(rxrSteamTurbulence, glslSteamTurbulence);
