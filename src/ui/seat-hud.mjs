/**
 * @file    src/ui/seat-hud.mjs
 * @brief   Fiche « Vous êtes assis » : ambiance sonore, distances, vue, conseils, réserver ou se lever.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Rendre explicite ce que le client perçoit depuis la chaise, au moment de décider.
 */

import { FEATURE_LABELS_FR, TABLE_STATUS, ZONE_LABELS_FR } from '../config/constants.mjs';
import { describeSeat, formatMeters } from '../interaction/seat-insights.mjs';
import { escapeHtml } from './escape-html.mjs';

const STYLE = `
.seat-hud { position: fixed; left: 18px; bottom: 18px; z-index: 210;
  width: min(560px, calc(100vw - 24px)); box-sizing: border-box; padding: 14px 16px 12px;
  border: 1px solid rgba(201, 161, 74, 0.55); border-radius: 16px; color: #f3ead9;
  background: linear-gradient(180deg, rgba(20, 16, 12, 0.92), rgba(12, 10, 8, 0.96));
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55); font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
.seat-hud[hidden] { display: none; }
.seat-hud h2 { margin: 0 0 2px; font: 600 16px/1.3 Georgia, serif; letter-spacing: 0.01em; }
.seat-hud .seat-sub { color: #bfae8f; font-size: 12px; }
.seat-hud .seat-meter { display: flex; align-items: center; gap: 10px; margin: 10px 0 8px; }
.seat-hud .seat-bar { flex: 1; height: 6px; border-radius: 3px; background: #2b241b; overflow: hidden; }
.seat-hud .seat-bar i { display: block; height: 100%; background: linear-gradient(90deg, #5f8f6a, #c9a14a, #b0503c); }
.seat-hud .seat-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; padding: 0; list-style: none; }
.seat-hud .seat-chips li { padding: 3px 9px; border-radius: 999px; background: rgba(201, 161, 74, 0.12); color: #e7d8b8; font-size: 12px; }
.seat-hud .seat-notes { margin: 6px 0 10px; padding-left: 18px; color: #d9cdb6; }
.seat-hud .seat-actions { display: flex; gap: 8px; align-items: center; }
.seat-hud button { border: 1px solid rgba(201, 161, 74, 0.6); border-radius: 10px; padding: 8px 12px; cursor: pointer;
  background: transparent; color: #f3ead9; font: 600 13px system-ui, sans-serif; }
.seat-hud button.primary { margin-left: auto; background: #c9a14a; color: #1a1206; border-color: #c9a14a; }
.seat-hud button:disabled { opacity: 0.45; cursor: not-allowed; }
.seat-hud .seat-hint { margin-top: 8px; color: #8f846f; font-size: 11.5px; }
`;

/**
 * Crée la fiche.
 * @param {{ container?: HTMLElement, getTables: () => object[], onReserve: (table: object) => Promise<boolean>,
 *   onLeave: () => void, onNext: (step: number) => void }} deps Dépendances.
 * @returns {{ show: (seat: object|null) => void, element: HTMLElement }} Fiche.
 */
export function createSeatHud({ container = document.body, getTables, onReserve, onLeave, onNext }) {
  const element = document.createElement('section');
  element.className = 'seat-hud';
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', 'Essai de la place');
  element.hidden = true;
  element.innerHTML = `<style>${STYLE}</style><div class="seat-body"></div>
    <div class="seat-actions">
      <button type="button" data-act="prev" aria-label="Chaise précédente">◀</button>
      <button type="button" data-act="next" aria-label="Chaise suivante">▶</button>
      <button type="button" data-act="leave">Me lever</button>
      <button type="button" class="primary" data-act="reserve">Réserver cette table</button>
    </div>
    <div class="seat-hint">Glissez pour regarder autour de vous · ◀ ▶ changer de chaise · Échap pour vous lever.
      Activez le son pour entendre la salle depuis cette place.</div>`;
  const body = element.querySelector('.seat-body');
  const reserve = element.querySelector('[data-act="reserve"]');
  let seat = null;

  function render() {
    const table = seat.table;
    const info = describeSeat(seat, { tables: getTables(), zone: table.zone });
    const features = (table.features ?? []).map((f) => FEATURE_LABELS_FR[f]).filter(Boolean);
    body.innerHTML = `
      <h2>Vous êtes assis · table ${escapeHtml(String(table.id))}</h2>
      <div class="seat-sub">${escapeHtml(ZONE_LABELS_FR[table.zone] ?? 'Salle')} · ${table.capacity} places ·
        chaise ${seat.index + 1}/${seat.count}${features.length ? ` · ${escapeHtml(features.join(' · '))}` : ''}</div>
      <div class="seat-meter"><span>🔊 ${info.label}</span>
        <span class="seat-bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${info.score}"
          aria-label="Niveau sonore estimé"><i style="width:${info.score}%"></i></span><span>${info.score}/100</span></div>
      <div>🪟 ${escapeHtml(info.view)}</div>
      <ul class="seat-chips">${info.distances
        .map((d) => `<li>${d.icon} ${escapeHtml(d.label)} ${formatMeters(d.meters)}</li>`)
        .join('')}</ul>
      <ul class="seat-notes">${info.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>`;
    const available = table.status === TABLE_STATUS.AVAILABLE;
    reserve.disabled = !available;
    reserve.textContent = available
      ? 'Réserver cette table'
      : table.status === 'reserved'
        ? 'Déjà réservée'
        : 'Indisponible';
    element.querySelector('[data-act="prev"]').disabled = seat.count < 2;
    element.querySelector('[data-act="next"]').disabled = seat.count < 2;
  }

  element.addEventListener('click', async (event) => {
    const act = event.target.closest('button')?.dataset.act;
    if (act === 'leave') onLeave();
    else if (act === 'prev') onNext(-1);
    else if (act === 'next') onNext(1);
    else if (act === 'reserve' && seat) {
      reserve.disabled = true;
      if (await onReserve(seat.table)) render();
      else reserve.disabled = false;
    }
  });

  container.appendChild(element);
  return {
    element,
    show(next) {
      seat = next;
      element.hidden = !seat;
      if (seat) render();
    },
  };
}
