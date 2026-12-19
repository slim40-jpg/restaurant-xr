/**
 * @file    src/net/table-day.mjs
 * @brief   Journée d'une table : pour chaque heure d'arrivée, libre, réservée (par vous ou un autre),
 *          occupée par des clients sur place, ou passée.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Logique pure (testée en Node) de la fiche de table : une réservation tient la table 2 h,
 *          la personne suivante peut la prendre dès la fin. Mêmes règles que la salle 3D
 *          (slots.mjs pour le chevauchement, slot-occupancy.mjs pour les clients sur place).
 */

import { takenTables } from './slot-occupancy.mjs';
import { SEATING_MINUTES, SERVICES, overlaps, serviceTimes, toDateKey, toMinutes, toTime } from './slots.mjs';

/** Délai minimal avant une arrivée le jour même (comme le sélecteur de créneau). */
export const LEAD_MINUTES = 30;

/**
 * Planning d'une table sur une journée.
 * @param {{ tableId: string, catalogue: { id: string, status: string }[], date: string,
 *   rows: { tableId: string, time: string, party?: number, mine?: boolean }[], now?: Date }} input
 *   Table, plan complet (pour les clients sur place), date, réservations actives de ce jour-là.
 * @returns {{ id: string, label: string, times: { time: string, state: 'free'|'mine'|'booked'|'busy'|'past',
 *   until?: string }[] }[]} Un bloc par service.
 */
export function planTableDay({ tableId, catalogue, date, rows, now = new Date() }) {
  const own = rows.filter((row) => row.tableId === tableId);
  const soon = date === toDateKey(now) ? now.getHours() * 60 + now.getMinutes() + LEAD_MINUTES : -1;
  return SERVICES.map((service) => ({
    id: service.id,
    label: service.label,
    times: serviceTimes(service).map((time) => {
      const holder = own.find((row) => overlaps({ date, time: row.time }, { date, time }));
      if (holder) {
        const until = toTime(toMinutes(holder.time) + SEATING_MINUTES);
        return { time, state: holder.mine ? 'mine' : 'booked', until, from: holder.time };
      }
      if (toMinutes(time) < soon) return { time, state: 'past' };
      return { time, state: takenTables(catalogue, { date, time }).has(tableId) ? 'busy' : 'free' };
    }),
  }));
}

/**
 * Première heure libre à partir d'une heure donnée (même service d'abord, puis la suite de la journée).
 * @param {ReturnType<typeof planTableDay>} day Planning.
 * @param {string} from Heure `HH:MM` de référence.
 * @returns {string|null} Heure libre, ou `null` si la table est prise toute la journée.
 */
export function nextFreeTime(day, from) {
  const all = day.flatMap((service) => service.times).filter((t) => t.state === 'free');
  return (all.find((t) => t.time >= from) ?? all[all.length - 1] ?? null)?.time ?? null;
}

/**
 * Réservations réelles de la table, regroupées en plages lisibles.
 * @param {ReturnType<typeof planTableDay>} day Planning.
 * @returns {{ from: string, until: string, mine: boolean }[]} Plages, sans doublon.
 */
export function bookingRanges(day) {
  const seen = new Map();
  for (const t of day.flatMap((service) => service.times)) {
    if (t.from && !seen.has(t.from))
      seen.set(t.from, { from: t.from, until: t.until, mine: t.state === 'mine' });
  }
  return [...seen.values()];
}
