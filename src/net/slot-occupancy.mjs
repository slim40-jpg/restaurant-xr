/**
 * @file    src/net/slot-occupancy.mjs
 * @brief   La salle telle qu'elle sera à un créneau : quelles tables les autres clients occupent.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Simulation déterministe (même créneau → même salle, sur tous les postes) : le nombre de
 *          tables prises suit la demande du créneau, et le choix des tables reste stable d'une demi-
 *          heure à l'autre. Il reste toujours au moins trois tables libres et une table occupée.
 */

import { TABLE_STATUS } from '../config/constants.mjs';
import { SERVICES, demandAt, overlaps, serviceOf, toMinutes } from './slots.mjs';

/** Tables toujours laissées libres, et minimum de tables occupées, quel que soit le créneau. */
export const MIN_FREE = 3;
export const MIN_TAKEN = 1;

/** Hachage FNV-1a 32 bits → [0, 1). */
function unit(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 2 ** 32;
}

/**
 * Tables prises par d'autres clients à ce créneau.
 * @param {Array<{ id: string, status: string }>} catalogue Tables du plan (statut d'origine).
 * @param {{ date: string, time: string }} slot Créneau consulté.
 * @returns {Set<string>} Identifiants des tables occupées.
 */
export function takenTables(catalogue, slot) {
  const service = serviceOf(slot.time) ?? SERVICES[1];
  // Une même tablée reste deux heures : le tirage change par bloc de 90 min, pas à chaque créneau.
  const block = Math.floor((toMinutes(slot.time) - toMinutes(service.first)) / 90);
  const bookable = catalogue.filter((t) => t.status !== TABLE_STATUS.UNAVAILABLE);
  const count = Math.max(
    MIN_TAKEN,
    Math.min(bookable.length - MIN_FREE, Math.round(demandAt(slot) * bookable.length))
  );
  const ranked = bookable
    .map((t) => ({ id: t.id, rank: unit(`${slot.date}|${service.id}|${block}|${t.id}`) }))
    .sort((a, b) => a.rank - b.rank);
  return new Set(ranked.slice(0, count).map((t) => t.id));
}

/**
 * Statut de chaque table à un créneau : hors service, réservée (réservations enregistrées qui
 * chevauchent le créneau), occupée par d'autres clients (simulation), ou libre.
 * @param {Array<{ id: string, status: string }>} catalogue Tables du plan (statut d'origine).
 * @param {{ date: string, time: string }} slot Créneau consulté.
 * @param {Map<string, string>} booked États issus des réservations (voir `computeTableStates`).
 * @returns {Map<string, string>} Statut final par table.
 */
export function statusesAt(catalogue, slot, booked) {
  const taken = takenTables(catalogue, slot);
  const result = new Map();
  for (const table of catalogue) {
    if (table.status === TABLE_STATUS.UNAVAILABLE) result.set(table.id, TABLE_STATUS.UNAVAILABLE);
    else if (booked.has(table.id)) result.set(table.id, booked.get(table.id));
    else result.set(table.id, taken.has(table.id) ? TABLE_STATUS.OCCUPIED : TABLE_STATUS.AVAILABLE);
  }
  return result;
}

/** Réservations (lignes) qui gênent un créneau donné. */
export const rowsAt = (rows, slot) =>
  slot ? rows.filter((row) => overlaps(row.date ? { date: row.date, time: row.time } : null, slot)) : rows;
