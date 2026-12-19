/**
 * @file    src/world/people/outfit.mjs
 * @brief   Tenues peintes sur le corps : col, gilet en V, cravate, bavette, ceinture, manches, barbe.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Fonctions pures (position au repos → couleur sRGB) : une tenue se lit et se teste sans
 *          Three.js. Repère du personnage pour 1,75 m : taille à 1,03 m, épaules à 1,39 m, il regarde +Z.
 */

import { mix } from './loft.mjs';

export const WAIST_Y = 1.03;
const SHIRT_WHITE = 0xf0ede6;
const BELT = 0x1a1410;
const BRASS = 0xc9a56b;
const LIPS = 0xa0524a;

/** Silhouette féminine : jupe ou cheveux longs, sans barbe. */
export const isFeminine = (look) =>
  !look.beard && (look.skirt || ['long', 'bun', 'bob'].includes(look.hairStyle));

/** Couleurs de la tenue : veste (dessus), chemise (dessous), manches. */
export function garmentColors(look) {
  const outer = look.vest ?? look.top;
  const shirt = look.vest || look.tie ? (look.vest ? look.top : SHIRT_WHITE) : outer;
  return { outer, shirt, sleeve: look.vest ? look.top : outer };
}

/**
 * Peintre du buste (bassin compris).
 * @param {ReturnType<import('./appearance.mjs').generateAppearance>} look Apparence.
 * @returns {(x: number, y: number, z: number) => number} Couleur selon la position.
 */
export function torsoPainter(look) {
  const { outer, shirt } = garmentColors(look);
  const staff = look.role !== 'guest';
  const fem = isFeminine(look);
  return (x, y, z) => {
    const ax = Math.abs(x);
    if (y < WAIST_Y) return look.coat ? outer : look.bottom;
    if (!look.skirt && !look.coat && y < WAIST_Y + 0.025) return BELT;
    if (y > 1.44 && ax < 0.06) return staff ? shirt : fem && z > 0 ? look.skin : outer;
    if (z > 0) {
      if (look.tie && ax < 0.013 + (y > 1.38 ? 0.006 : 0) && y > 1.12) return look.tie;
      if ((look.vest || look.tie) && ax < Math.max(0, y - (look.vest ? 1.2 : 1.24)) * 0.24) return shirt;
      if (look.apron && look.role !== 'waiter' && ax < 0.095 && y < 1.33) return look.apron;
      if (look.coat && Math.abs(ax - 0.052) < 0.008 && (y - 1.08) % 0.075 < 0.016) return BRASS;
    }
    return outer;
  };
}

/** Peintre du cou : col de chemise pour le personnel, peau sinon. */
export function neckPainter(look) {
  const { shirt } = garmentColors(look);
  const collar = look.role !== 'guest';
  return (x, y) => (collar && y < 1.475 ? shirt : look.skin);
}

/**
 * Peintre d'un bras : manche longue, courte ou retroussée, poignet nu.
 * @param {object} look Apparence.
 * @returns {(x: number, y: number) => number} Couleur selon la hauteur.
 */
export function armPainter(look) {
  const { sleeve } = garmentColors(look);
  return (x, y) => {
    if (look.sleeves === 'short') return y > 1.27 ? sleeve : look.skin;
    if (look.sleeves === 'rolled') {
      if (y > 1.18) return sleeve;
      return y > 1.145 ? mix(sleeve, 0x000000, 0.18) : look.skin;
    }
    return y > 0.882 ? sleeve : look.skin;
  };
}

/** Peintre des jambes : pantalon, ou jambes nues sous une jupe. */
export const legPainter = (look) => (look.skirt ? look.skin : look.bottom);

/** Peintre des chaussures : semelle plus sombre. */
export const shoePainter = (look) => (x, y) => (y < 0.016 ? mix(look.shoes, 0x000000, 0.45) : look.shoes);

/**
 * Peintre de la tête : peau, joues légèrement rosées, barbe éventuelle.
 * @param {object} look Apparence.
 * @returns {(x: number, y: number, z: number) => number} Couleur selon la position.
 */
export function headPainter(look) {
  const blush = mix(look.skin, 0xd0705f, 0.12);
  return (x, y, z) => {
    const ax = Math.abs(x);
    if (look.beard && z > -0.035 && y < 1.6 && !(ax < 0.024 && y > 1.574 && y < 1.592 && z > 0.07))
      return look.hair;
    if (look.beard && z > 0.07 && ax < 0.027 && y >= 1.6 && y < 1.607) return look.hair;
    if (z > 0.045 && ax > 0.028 && ax < 0.07 && y > 1.598 && y < 1.632) return blush;
    return look.skin;
  };
}

/** Couleur des lèvres, tirée de la peau. */
export const lipColor = (look) => mix(look.skin, LIPS, 0.45);
