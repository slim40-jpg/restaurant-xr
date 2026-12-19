/**
 * @file    src/ui/table-day-view.mjs
 * @brief   Planning d'une table dans sa fiche : heures libres, réservées (par vous ou un autre),
 *          prises par des clients sur place, et plages « réservée de … à …, libre ensuite ».
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Affichage seul : le planning vient de net/table-day.mjs ; un clic sur une heure libre
 *          est remonté à l'appelant, qui change de créneau.
 */

import { bookingRanges } from '../net/table-day.mjs';

const h = (time) => time.replace(':', 'h');

/** Libellé et infobulle de chaque état. */
const STATES = {
  free: ['libre', 'Libre : cliquez pour choisir cette heure'],
  mine: ['vous', 'Votre réservation'],
  booked: ['réservée', 'Réservée par un autre client'],
  busy: ['occupée', 'Clients déjà attablés'],
  past: ['passée', 'Trop tard pour aujourd’hui'],
};

export const DAY_STYLE = `
.tday { margin: 0 0 14px; padding: 10px; border: 1px solid rgba(176, 140, 87, 0.28); border-radius: 10px; }
.tday-title { margin: 0 0 8px; font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #b08c57; }
.tday-service { display: grid; grid-template-columns: 54px 1fr; gap: 6px; align-items: center; margin-top: 6px; }
.tday-label { color: #9a9ab0; font-size: 11.5px; } .tday-times { display: flex; flex-wrap: wrap; gap: 4px; }
.tday-time { min-width: 44px; padding: 3px 5px; border: 1px solid transparent; border-radius: 7px; font: 600 11.5px system-ui, sans-serif; }
.tday-time[data-state="free"] { background: rgba(74, 222, 128, 0.14); color: #86efac; cursor: pointer; }
.tday-time[data-state="free"]:hover { background: rgba(74, 222, 128, 0.3); }
.tday-time[data-state="mine"] { background: rgba(216, 189, 143, 0.25); color: #f0dcb4; }
.tday-time[data-state="booked"] { background: rgba(248, 113, 113, 0.16); color: #fca5a5; }
.tday-time[data-state="busy"] { background: rgba(148, 148, 168, 0.16); color: #a1a1b5; }
.tday-time[data-state="past"] { background: transparent; color: #55556a; text-decoration: line-through; }
.tday-time.is-current { border-color: #e6c88f; }
.tday-ranges { list-style: none; margin: 8px 0 0; padding: 0; color: #c9c9d8; font-size: 12px; }
.tday-ranges li + li { margin-top: 2px; } .tday-legend { margin: 8px 0 0; color: #77778c; font-size: 11px; }
`;

/**
 * Crée le bloc de planning.
 * @param {{ onPick: (time: string) => void }} handlers Choix d'une heure libre.
 * @returns {{ element: HTMLElement, render: (plan: { dateLabel: string, current: string,
 *   services: ReturnType<import('../net/table-day.mjs').planTableDay> }|null) => void }} Bloc et rendu.
 */
export function createTableDayView({ onPick }) {
  const element = document.createElement('section');
  element.className = 'tday';
  element.hidden = true;

  element.addEventListener('click', (event) => {
    const chip = event.target.closest('.tday-time[data-state="free"]');
    if (chip) onPick(chip.dataset.time);
  });

  function render(plan) {
    element.hidden = !plan;
    if (!plan) return;
    const rows = plan.services
      .map((service) => {
        const chips = service.times
          .map(({ time, state, until }) => {
            const [label, tip] = STATES[state];
            const detail = until ? ` jusqu’à ${h(until)}` : '';
            const current = time === plan.current ? ' is-current' : '';
            const tag = state === 'free' ? 'button type="button"' : 'span';
            return `<${tag} class="tday-time${current}" data-state="${state}" data-time="${time}"
              title="${h(time)} · ${tip}${detail}" aria-label="${h(time)} ${label}${detail}">${h(time)}</${tag.split(' ')[0]}>`;
          })
          .join('');
        return `<div class="tday-service"><span class="tday-label">${service.label}</span><div class="tday-times">${chips}</div></div>`;
      })
      .join('');
    const ranges = bookingRanges(plan.services)
      .map(
        (r) =>
          `<li>${r.mine ? '★ Votre réservation' : '● Réservée'} de ${h(r.from)} à ${h(r.until)} · libre ensuite dès ${h(r.until)}</li>`
      )
      .join('');
    element.innerHTML = `
      <p class="tday-title">Disponibilités · ${plan.dateLabel}</p>
      ${rows}
      ${ranges ? `<ul class="tday-ranges">${ranges}</ul>` : ''}
      <p class="tday-legend">Une réservation tient la table 2 h ; le client suivant la prend dès la fin.
        Vert : libre (cliquez) · rouge : réservée · gris : clients sur place.</p>`;
  }

  return { element, render };
}
