/**
 * @file    src/interaction/seat-insights.mjs
 * @brief   Ce qu'on vit depuis une place : bruit estimé, distances utiles, vue, lumière, conseils.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Fonctions pures (aucun Three.js) : la fiche « assis à la table » et les tests s'en servent.
 */

import { ROOM_ANCHORS, ROOM_LAYOUT } from '../world/layout.mjs';

/** Repères du lieu, en mètres (repère du restaurant). */
export const LANDMARKS = Object.freeze({
  kitchen: Object.freeze({
    x: ROOM_ANCHORS.kitchen.x,
    z: -ROOM_LAYOUT.DEPTH / 2,
    label: 'Cuisine',
    icon: '🍳',
  }),
  wc: Object.freeze({ x: ROOM_ANCHORS.wc.x, z: -ROOM_LAYOUT.DEPTH / 2, label: 'Toilettes', icon: '🚻' }),
  bar: Object.freeze({ x: ROOM_ANCHORS.bar.counterX, z: ROOM_ANCHORS.bar.z, label: 'Bar', icon: '🍸' }),
  entrance: Object.freeze({
    x: ROOM_ANCHORS.entrance.x,
    z: ROOM_ANCHORS.entrance.z,
    label: 'Entrée',
    icon: '🚪',
  }),
});

/** Poids sonore de chaque source à 1 m (unités arbitraires, calées à l'oreille). */
const LOUDNESS = { kitchen: 3.2, bar: 2.4, entrance: 1.6, wc: 0.8, table: 1.0 };

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Atténuation avec la distance, bornée à 1,2 m (on ne s'assoit pas dans le passe-plat). */
const falloff = (d) => Math.max(1.2, d) ** 1.6;

/**
 * Note de bruit 0–100 d'une place : sources atténuées en 1/d^1,6 (entre champ libre et salle
 * réverbérante), sommées puis compressées en logarithme comme le fait l'oreille.
 * @param {{ x: number, z: number }} seat Place.
 * @param {Array<{ x: number, z: number, status: string }>} tables Tables et leur statut.
 * @param {boolean} [outdoor=false] Place en terrasse (la salle s'entend à peine).
 * @returns {number} Note entière, 0 = silence, 100 = au pied du passe-plat un samedi.
 */
export function noiseScore(seat, tables, outdoor = false) {
  let energy = 0;
  if (!outdoor) {
    for (const key of ['kitchen', 'bar', 'entrance', 'wc']) {
      energy += LOUDNESS[key] / falloff(distance(seat, LANDMARKS[key]));
    }
  }
  for (const t of tables) {
    const d = distance(seat, t);
    if (d < 0.5) continue; // sa propre table
    if (t.status === 'occupied') energy += LOUDNESS.table / falloff(d);
  }
  return Math.round(Math.min(100, Math.max(0, Math.log10(1 + energy * 12) * 45)));
}

/**
 * Libellé d'ambiance associé à une note de bruit.
 * @param {number} score Note 0–100.
 * @returns {string} « Calme », « Feutré », « Animé » ou « Très animé ».
 */
export function noiseLabel(score) {
  if (score < 36) return 'Calme';
  if (score < 48) return 'Feutré';
  if (score < 58) return 'Animé';
  return 'Très animé';
}

/** Arrondi lisible d'une distance (« 4 m », « 12 m »). */
export const formatMeters = (m) => `${m < 10 ? m.toFixed(1).replace('.', ',') : Math.round(m)} m`;

/**
 * Analyse complète d'une place.
 * @param {{ x: number, z: number, yaw?: number }} seat Position de la chaise et regard (yaw caméra).
 * @param {{ tables: Array<{ x: number, z: number, status: string }>, zone?: string }} context
 *   Tables du lieu et zone de la table choisie.
 * @returns {{ score: number, label: string, distances: Array<{ key: string, label: string, icon: string,
 *   meters: number }>, view: string, notes: string[] }} Analyse.
 */
export function describeSeat(seat, { tables, zone = '' }) {
  const outdoor = zone === 'terrace' || seat.z > ROOM_LAYOUT.DEPTH / 2;
  const score = noiseScore(seat, tables, outdoor);
  const distances = Object.entries(LANDMARKS)
    .map(([key, l]) => ({ key, label: l.label, icon: l.icon, meters: distance(seat, l) }))
    .sort((a, b) => a.meters - b.meters);

  let view = 'Vue sur la salle et les voûtes';
  if (outdoor) view = 'En plein air, sous la pergola et les guirlandes';
  else if (seat.x < -ROOM_LAYOUT.WIDTH / 2 + 2.6) view = 'Contre la verrière : vue sur la rue';
  else if (seat.z < -ROOM_LAYOUT.DEPTH / 2 + 2) view = 'Dos au mur émeraude, toute la salle devant vous';
  else if (Math.abs(seat.z - -2.6) < 2.2) view = 'Face aux îlots de bar et au service';

  const notes = [];
  const near = Object.fromEntries(distances.map((d) => [d.key, d.meters]));
  if (!outdoor && near.kitchen < 4.5)
    notes.push('Proche de la cuisine : vous entendrez le passe et les poêles.');
  if (!outdoor && near.wc < 4) notes.push('Toilettes à quelques pas : allées et venues possibles.');
  if (!outdoor && near.wc >= 10) notes.push('Loin des toilettes.');
  if (near.entrance < 4) notes.push('Près de l’entrée : arrivées des clients et air de la rue.');
  if (!outdoor && near.bar < 3.5) notes.push('À côté du bar : shaker et percolateur rythment la soirée.');
  if (score < 36) notes.push('Place calme, idéale pour discuter.');
  else if (score >= 58)
    notes.push('Place très vivante : parfait pour l’ambiance, moins pour un tête-à-tête.');
  return { score, label: noiseLabel(score), distances, view, notes };
}
