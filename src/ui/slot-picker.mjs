/**
 * @file    src/ui/slot-picker.mjs
 * @brief   « Quand venez-vous ? » : jour et heure d'arrivée, et ce que la salle sera à ce moment-là.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Premier choix du parcours : la salle 3D, la lumière et les tables libres suivent le
 *          créneau. Les heures déjà passées aujourd'hui sont grisées.
 */

import {
  SERVICES,
  formatDate,
  serviceOf,
  serviceTimes,
  toDateKey,
  toMinutes,
  upcomingDates,
} from '../net/slots.mjs';

const STYLE = `
.slot-picker { margin: 0 0 8px; padding: 0 0 8px; border-bottom: 1px solid #2a2a3d; }
.slot-picker h2 { margin: 0 0 6px; font-size: 12px; letter-spacing: 0.04em; text-transform: uppercase; color: #f0d9a8; }
.slot-row { display: grid; grid-template-columns: 1.3fr 1fr; gap: 6px; }
.slot-row select { width: 100%; padding: 3px 4px; border-radius: 4px; border: 1px solid #5a4a30; background: #1e1a14;
  color: #f3e7d3; font: inherit; }
.slot-row select:focus-visible { outline: 2px solid #e6c88f; outline-offset: 1px; }
.slot-mood { margin: 6px 0 0; color: #cbb489; font-size: 11.5px; }
`;

/**
 * Crée le sélecteur de créneau.
 * @param {{ container: HTMLElement, slot: { date: string, time: string }, now?: Date,
 *   onChange: (slot: { date: string, time: string }) => void }} options Conteneur (le sélecteur se
 *   place en tête), créneau initial, instant courant et rappel de changement.
 * @returns {{ element: HTMLElement, set: (slot: object) => void,
 *   describe: (summary: { free: number, fill: number }) => void }} Sélecteur monté.
 */
export function createSlotPicker({ container, slot, now = new Date(), onChange }) {
  const element = document.createElement('section');
  element.className = 'slot-picker';
  element.setAttribute('aria-label', 'Créneau de réservation');
  element.innerHTML = `
    <style>${STYLE}</style>
    <h2>Quand venez-vous ?</h2>
    <div class="slot-row">
      <select class="slot-date" aria-label="Jour">
        ${upcomingDates(now)
          .map((key) => `<option value="${key}">${formatDate(key, now)}</option>`)
          .join('')}
      </select>
      <select class="slot-time" aria-label="Heure d’arrivée">
        ${SERVICES.map(
          (s) =>
            `<optgroup label="${s.label}">${serviceTimes(s)
              .map((t) => `<option value="${t}">${t.replace(':', 'h')}</option>`)
              .join('')}</optgroup>`
        ).join('')}
      </select>
    </div>
    <p class="slot-mood" aria-live="polite"></p>
  `;
  const dateSelect = element.querySelector('.slot-date');
  const timeSelect = element.querySelector('.slot-time');
  const mood = element.querySelector('.slot-mood');
  const today = toDateKey(now);
  const soon = now.getHours() * 60 + now.getMinutes() + 30;

  /** Grise les heures passées aujourd'hui et se rabat sur la première heure possible. */
  function lockPast() {
    const isToday = dateSelect.value === today;
    for (const option of timeSelect.options) option.disabled = isToday && toMinutes(option.value) < soon;
    if (timeSelect.selectedOptions[0]?.disabled)
      timeSelect.value = [...timeSelect.options].find((o) => !o.disabled)?.value ?? timeSelect.value;
  }

  const read = () => ({ date: dateSelect.value, time: timeSelect.value });

  function set(next) {
    // Date hors des 14 prochains jours (lien de démonstration) : on l'ajoute plutôt que de mentir.
    if (![...dateSelect.options].some((o) => o.value === next.date))
      dateSelect.prepend(new Option(formatDate(next.date, now), next.date));
    dateSelect.value = next.date;
    timeSelect.value = next.time;
    lockPast();
  }

  [dateSelect, timeSelect].forEach((select) =>
    select.addEventListener('change', () => {
      lockPast();
      onChange(read());
    })
  );

  set(slot);
  container.prepend(element);

  return {
    element,
    set,
    describe({ free, fill }) {
      const service = serviceOf(timeSelect.value);
      const icon = service?.id === 'lunch' ? '☀️' : '🌙';
      const tables =
        free === 0
          ? 'complet pour votre groupe'
          : `${free} table${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''} pour vous`;
      mood.textContent = `${icon} ${service?.label ?? ''} · salle pleine à ${Math.round(fill * 100)} % · ${tables}`;
    },
  };
}
