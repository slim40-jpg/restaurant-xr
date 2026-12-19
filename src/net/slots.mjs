/**
 * @file    src/net/slots.mjs
 * @brief   Créneaux de réservation : services du midi et du soir, durée d'une tablée, demande.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Règles pures (aucun DOM, aucun Three.js) partagées par les magasins, la salle et l'interface.
 *          Une réservation tient la table 2 h : deux créneaux se chevauchent s'ils sont le même jour
 *          à moins de 2 h d'écart. La demande dit à quel point la salle est pleine à cette heure-là.
 */

/** Durée pendant laquelle une réservation occupe la table (minutes). */
export const SEATING_MINUTES = 120;

/** Services du restaurant : premières et dernières arrivées, toutes les 30 minutes. */
export const SERVICES = Object.freeze([
  Object.freeze({ id: 'lunch', label: 'Déjeuner', first: '12:00', last: '14:00' }),
  Object.freeze({ id: 'dinner', label: 'Dîner', first: '19:30', last: '22:30' }),
]);

const pad = (n) => String(n).padStart(2, '0');

/** `HH:MM` → minutes depuis minuit. */
export const toMinutes = (time) => {
  const [h, m] = String(time).split(':').map(Number);
  return h * 60 + m;
};

/** Minutes depuis minuit → `HH:MM`. */
export const toTime = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

/** Date locale → `AAAA-MM-JJ` (sans passer par l'UTC, qui décalerait la date le soir). */
export const toDateKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** `AAAA-MM-JJ` → Date locale à midi (évite les sauts d'heure d'été). */
export const fromDateKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/** Heures d'arrivée proposées, service par service. */
export function serviceTimes(service) {
  const times = [];
  for (let t = toMinutes(service.first); t <= toMinutes(service.last); t += 30) times.push(toTime(t));
  return times;
}

/** Service auquel appartient une heure (`null` en dehors des services). */
export const serviceOf = (time) => SERVICES.find((s) => serviceTimes(s).includes(time)) ?? null;

/**
 * Deux créneaux se gênent-ils ? Un créneau absent (réservation ancienne, sans heure) bloque tout.
 * @param {{ date?: string, time?: string }|null|undefined} a Premier créneau.
 * @param {{ date?: string, time?: string }|null|undefined} b Second créneau.
 * @returns {boolean} `true` si la même table ne peut pas servir les deux.
 */
export function overlaps(a, b) {
  if (!a?.date || !b?.date) return true;
  return a.date === b.date && Math.abs(toMinutes(a.time) - toMinutes(b.time)) < SEATING_MINUTES;
}

/**
 * Prochain créneau encore réservable : ce midi, ce soir, sinon demain soir.
 * @param {Date} now Instant courant.
 * @returns {{ date: string, time: string }} Créneau par défaut.
 */
export function defaultSlot(now) {
  const minutes = now.getHours() * 60 + now.getMinutes();
  for (const service of SERVICES) {
    const next = serviceTimes(service).find((t) => toMinutes(t) >= minutes + 30);
    if (next)
      return { date: toDateKey(now), time: service.id === 'dinner' && next < '20:30' ? '20:30' : next };
  }
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12);
  return { date: toDateKey(tomorrow), time: '20:30' };
}

/** Les `count` prochains jours (aujourd'hui compris), en clés `AAAA-MM-JJ`. */
export function upcomingDates(now, count = 14) {
  return Array.from({ length: count }, (_, i) =>
    toDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12))
  );
}

const DAY = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * Libellé lisible d'une date : « Aujourd'hui », « Demain » ou « sam. 21 déc. ».
 * @param {string} key Date `AAAA-MM-JJ`.
 * @param {Date} [now] Référence pour « aujourd'hui ».
 * @returns {string} Libellé.
 */
export function formatDate(key, now = new Date()) {
  if (key === toDateKey(now)) return 'Aujourd’hui';
  if (key === toDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12))) return 'Demain';
  return DAY.format(fromDateKey(key));
}

/** « sam. 21 déc. à 20:30 » (ou « ce soir à 20:30 »). */
export const formatSlot = (slot, now = new Date()) => {
  const day = formatDate(slot.date, now);
  return `${day === 'Aujourd’hui' ? (toMinutes(slot.time) >= 17 * 60 ? 'ce soir' : 'ce midi') : day} à ${slot.time.replace(':', 'h')}`;
};

/** Affluence relative par jour (dimanche = 0) : le samedi soir est complet, le mardi est calme. */
const WEEKDAY = [0.75, 0.45, 0.4, 0.5, 0.7, 0.95, 1];

/**
 * Taux de remplissage attendu de la salle à ce créneau, entre 0,15 et 0,9.
 * Pic au cœur du service (13 h, 21 h), creux aux premières et dernières arrivées.
 * @param {{ date: string, time: string }} slot Créneau.
 * @returns {number} Remplissage 0..1.
 */
export function demandAt(slot) {
  const day = WEEKDAY[fromDateKey(slot.date).getDay()];
  const t = toMinutes(slot.time);
  const lunch = serviceOf(slot.time)?.id === 'lunch';
  const peak = lunch ? 13 * 60 : 21 * 60;
  const width = lunch ? 75 : 100;
  const curve = Math.exp(-(((t - peak) / width) ** 2));
  const base = lunch ? 0.55 : 0.78;
  return Math.min(0.9, Math.max(0.15, base * day * (0.45 + 0.55 * curve) + (lunch ? 0 : 0.08)));
}

/** Heure décimale d'un créneau (pour la lumière du jour). */
export const hourOf = (slot) => toMinutes(slot.time) / 60;
