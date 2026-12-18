/**
 * @file    src/world/people/appearance.mjs
 * @brief   Tirage de l'apparence d'un personnage : peau, cheveux, tenue, taille, selon son rôle.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Données pures (aucun Three.js) : la diversité de la salle est testable et reproductible.
 */

import { createRng, pick, range } from './rng.mjs';

/** Teintes de peau, des plus claires aux plus foncées (réalisme : une salle de Barcelone). */
export const SKIN_TONES = Object.freeze([
  0xf3d6c0, 0xe8bf9f, 0xd9a47e, 0xc68d64, 0xa86e4a, 0x8a5634, 0x5f3a23,
]);
export const HAIR_COLORS = Object.freeze([
  0x1b1410, 0x2e1f16, 0x4a2f1d, 0x7a5232, 0xb48a55, 0xd8c08a, 0x8c8c8c, 0x6b2a1a,
]);
export const HAIR_STYLES = Object.freeze(['short', 'long', 'bun', 'bald', 'curly', 'bob']);
const CASUAL_TOPS = Object.freeze([
  0x2d3e5c, 0x6e1f2a, 0xe9e3d6, 0x1f3a2e, 0x8a6a3a, 0x3b3b40, 0xb24c3a, 0x5c6f8a, 0xd8b26a, 0x26262a,
  0x7d4e78,
]);
const CASUAL_BOTTOMS = Object.freeze([0x1e2430, 0x2a2622, 0x34404f, 0x5a4a3a, 0x111114, 0x6b6257]);
const SHOES = Object.freeze([0x1a1512, 0x3b2a1e, 0x101010, 0x5a3b26]);

/** Tenues imposées par rôle : le personnel se reconnaît au premier coup d'œil. */
export const UNIFORMS = Object.freeze({
  waiter: { top: 0xf2f0ea, bottom: 0x15151a, vest: 0x15151a, apron: 0x15151a, sleeves: 'long' },
  bartender: { top: 0x1c1c20, bottom: 0x15151a, apron: 0x5a3b26, sleeves: 'rolled' },
  chef: { top: 0xf7f6f2, bottom: 0x2a2a2e, apron: 0xf7f6f2, hat: 'toque', sleeves: 'long' },
  host: { top: 0x23232b, bottom: 0x23232b, sleeves: 'long', tie: 0x8c1f28 },
  doorman: { top: 0x1d2b3a, bottom: 0x1d2b3a, sleeves: 'long', hat: 'cap', coat: true },
});

export const ROLES = Object.freeze(['guest', ...Object.keys(UNIFORMS)]);

/**
 * Tire une apparence complète.
 * @param {number} seed Graine (voir `hashString`).
 * @param {'guest'|'waiter'|'bartender'|'chef'|'host'|'doorman'} [role='guest'] Rôle du personnage.
 * @returns {{ role: string, skin: number, hair: number, hairStyle: string, top: number, bottom: number,
 *   shoes: number, sleeves: string, skirt: boolean, height: number, build: number,
 *   glasses: boolean, beard: boolean, vest?: number, apron?: number, hat?: string, tie?: number,
 *   coat?: boolean, tempo: number }} Apparence figée.
 */
export function generateAppearance(seed, role = 'guest') {
  const rng = createRng(seed);
  const uniform = UNIFORMS[role] ?? null;
  const hairStyle = pick(rng, HAIR_STYLES);
  const longHair = hairStyle === 'long' || hairStyle === 'bun' || hairStyle === 'bob';
  const greyChance = rng() < 0.12;

  const base = {
    role,
    skin: pick(rng, SKIN_TONES),
    hair: greyChance ? 0x9a9a98 : pick(rng, HAIR_COLORS),
    hairStyle: uniform?.hat === 'toque' && hairStyle === 'long' ? 'bun' : hairStyle,
    shoes: pick(rng, SHOES),
    height: range(rng, 0.92, 1.07),
    build: range(rng, 0.9, 1.15),
    glasses: rng() < 0.22,
    beard: !longHair && rng() < 0.3,
    // Tempo propre à chacun : deux convives ne gesticulent jamais en phase.
    tempo: range(rng, 0.8, 1.25),
  };

  if (uniform) {
    return Object.freeze({ ...base, ...uniform, skirt: false });
  }

  return Object.freeze({
    ...base,
    top: pick(rng, CASUAL_TOPS),
    bottom: pick(rng, CASUAL_BOTTOMS),
    sleeves: pick(rng, ['long', 'long', 'short', 'rolled']),
    skirt: longHair && rng() < 0.45,
  });
}
