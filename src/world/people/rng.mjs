/**
 * @file    src/world/people/rng.mjs
 * @brief   Générateur pseudo-aléatoire déterministe (mulberry32) et utilitaires de tirage.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Rend la foule reproductible : même graine = mêmes visages, mêmes tenues, mêmes gestes.
 *          Indispensable pour des tests stables et une démo identique d'une séance à l'autre.
 */

/**
 * Crée un générateur uniforme dans [0, 1).
 * @param {number} seed Graine entière.
 * @returns {() => number} Fonction de tirage.
 */
export function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Tire un réel dans [min, max).
 * @param {() => number} rng Générateur.
 * @param {number} min Borne basse.
 * @param {number} max Borne haute.
 * @returns {number} Valeur tirée.
 */
export function range(rng, min, max) {
  return min + (max - min) * rng();
}

/**
 * Tire un élément d'un tableau.
 * @template T
 * @param {() => number} rng Générateur.
 * @param {readonly T[]} items Tableau non vide.
 * @returns {T} Élément tiré.
 */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length) % items.length];
}

/**
 * Hache une chaîne en entier 32 bits (FNV-1a) : graine stable à partir d'un identifiant.
 * @param {string} text Texte à hacher (ex. `T04#2`).
 * @returns {number} Entier non signé.
 */
export function hashString(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
