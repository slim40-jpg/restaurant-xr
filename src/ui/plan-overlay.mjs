/**
 * @file    src/ui/plan-overlay.mjs
 * @brief   Calque du plan de salle : une étiquette par table à la couleur de son statut, un en-tête
 *          (créneau, retour à la salle) et une légende qui compte les tables.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Interface seule (DOM) : la caméra et la scène sont pilotées par `app/plan-view.mjs`.
 *          Le calque capte les clics : rien ne passe au monde 3D tant que le plan est ouvert.
 */

import { STATUS_COLORS, STATUS_LABELS_FR, TABLE_STATUS } from '../config/constants.mjs';
import { escapeHtml } from './escape-html.mjs';

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const LEGEND = [
  TABLE_STATUS.AVAILABLE,
  TABLE_STATUS.OCCUPIED,
  TABLE_STATUS.RESERVED,
  TABLE_STATUS.UNAVAILABLE,
];

/**
 * Crée le calque (masqué).
 * @param {{ onPick: (id: string) => void, onClose: () => void }} handlers Clic sur une table, retour.
 * @returns {{ element: HTMLElement, show: () => void, hide: () => void,
 *   render: (tables: Array<{ id: string, capacity: number, status: string, zone: string }>, slot: string) => void,
 *   place: (id: string, x: number, y: number) => void }} Calque.
 */
export function createPlanOverlay({ onPick, onClose }) {
  const element = document.createElement('div');
  element.className = 'plan-view';
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', 'Plan de salle');
  element.innerHTML = `
    <header class="plan-head">
      <div><strong>Plan de salle</strong> <span class="plan-slot"></span></div>
      <button type="button" class="plan-close">✕ Revenir dans la salle</button>
    </header>
    <div class="plan-labels"></div>
    <footer class="plan-legend" aria-live="polite"></footer>
    <p class="plan-hint">Cuisine en haut, rue en bas · cliquez une table pour sa fiche · Échap pour revenir</p>`;
  const labels = element.querySelector('.plan-labels');
  const legend = element.querySelector('.plan-legend');
  const slotText = element.querySelector('.plan-slot');
  const buttons = new Map();

  element.querySelector('.plan-close').addEventListener('click', () => onClose());
  labels.addEventListener('click', (event) => {
    const button = event.target.closest('.plan-table');
    if (button) onPick(button.dataset.id);
  });
  document.body.append(element);

  return {
    element,
    show() {
      element.hidden = false;
      element.querySelector('.plan-close').focus({ preventScroll: true });
    },
    hide() {
      element.hidden = true;
    },

    /** Reconstruit étiquettes et légende (statuts du créneau affiché). */
    render(tables, slot) {
      slotText.textContent = slot ? `· ${slot}` : '';
      labels.replaceChildren();
      buttons.clear();
      tables.forEach((table, order) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `plan-table is-${table.status}`;
        button.dataset.id = table.id;
        button.style.setProperty('--i', String(order));
        button.style.setProperty('--status', css(STATUS_COLORS[table.status] ?? STATUS_COLORS.unavailable));
        const status = STATUS_LABELS_FR[table.status] ?? table.status;
        button.setAttribute('aria-label', `Table ${table.id}, ${table.capacity} places, ${status}`);
        button.title = `${table.zone} · ${status}`;
        button.innerHTML = `<b>${escapeHtml(table.id)}</b><span>${table.capacity}</span>`;
        labels.append(button);
        buttons.set(table.id, button);
      });
      const counts = LEGEND.map((status) => [status, tables.filter((t) => t.status === status).length]);
      legend.innerHTML = counts
        .filter(([status, n]) => n > 0 || status !== TABLE_STATUS.UNAVAILABLE)
        .map(
          ([status, n]) =>
            `<span class="plan-key" data-status="${status}" style="--status:${css(STATUS_COLORS[status])}">` +
            `<i></i>${escapeHtml(STATUS_LABELS_FR[status])} <b>${n}</b></span>`
        )
        .join('');
    },

    /** Place l'étiquette d'une table (coordonnées écran, en pixels). */
    place(id, x, y) {
      const button = buttons.get(id);
      if (button)
        button.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    },
  };
}
