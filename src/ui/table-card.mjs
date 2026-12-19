/**
 * @file    src/ui/table-card.mjs
 * @brief   Fiche latérale d'une table : caractéristiques, statut et menu, avec réservation explicite.
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-11-17
 * @role    Afficher une table cliquée sans réserver, puis laisser le client confirmer via un bouton.
 */

import {
  FEATURE_LABELS_FR,
  STATUS_COLORS,
  STATUS_LABELS_FR,
  TABLE_STATUS,
  ZONE_LABELS_FR,
} from '../config/constants.mjs';
import { createMenuList } from './menu-list.mjs';

/** Libellé du bouton de réservation selon l'état courant de la table. */
const RESERVE_LABELS = { available: 'Réserver cette table', reserved: 'Déjà réservée', occupied: 'Occupée' };

let cardCounter = 0;

/** Feuille de style locale, préfixée `tcard-` pour éviter toute collision. */
const STYLE_TEXT = `
.tcard { position: fixed; top: 50%; right: 18px; transform: translateY(-50%); z-index: 200;
  width: min(360px, 34vw); max-height: 70vh; display: flex; flex-direction: column; box-sizing: border-box;
  border: 1px solid rgba(176, 140, 87, 0.55); border-radius: 14px; background: #0d0d16; color: #e8e8f0;
  font: 13px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55); overflow: hidden; }
.tcard[hidden] { display: none; } .tcard-close:hover { background: rgba(176, 140, 87, 0.14); }
.tcard-head { display: flex; align-items: flex-start; gap: 10px; padding: 14px 16px 10px;
  border-bottom: 1px solid rgba(176, 140, 87, 0.28); }
.tcard-title { margin: 0; font-size: 15px; letter-spacing: 0.02em; color: #f3e7d3; }
.tcard-close { margin-left: auto; width: 28px; height: 28px; border: 1px solid rgba(176, 140, 87, 0.5); border-radius: 8px; background: transparent; color: #b08c57; font-size: 16px; line-height: 1; cursor: pointer; }
.tcard-body { padding: 12px 16px; overflow-y: auto; }
.tcard-facts { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0 0 14px; }
.tcard-facts dt { color: #9a9ab0; font-size: 12px; } .tcard-facts dd { margin: 0; }
.tcard-status { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
.tcard-dot { width: 8px; height: 8px; border-radius: 50%; } .tcard-course + .tcard-course { margin-top: 12px; }
.tcard-course-title { margin: 0 0 6px; font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #b08c57; }
.tcard-items { list-style: none; margin: 0; padding: 0; }
.tcard-item { display: grid; grid-template-columns: 1fr auto; grid-template-areas: "name price" "desc desc";
  gap: 1px 10px; padding: 6px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.06); }
.tcard-item:last-child { border-bottom: 0; } .tcard-item-name { grid-area: name; color: #f0f0f6; }
.tcard-item-price { grid-area: price; color: #d8bd8f; white-space: nowrap; } .tcard-item-desc { grid-area: desc; color: #8e8ea6; font-size: 11.5px; }
.tcard-item-tag { margin-left: 6px; padding: 0 5px; border-radius: 999px; background: rgba(176, 140, 87, 0.16);
  color: #cbb489; font-size: 10px; text-transform: uppercase; }
.tcard-foot { display: grid; gap: 8px; padding: 12px 16px 14px; border-top: 1px solid rgba(176, 140, 87, 0.28); }
.tcard-try { width: 100%; padding: 9px 12px; border: 1px solid #b08c57; border-radius: 10px; background: transparent;
  color: #f0dcb4; font: 600 13px system-ui, sans-serif; cursor: pointer; } .tcard-try:hover { background: rgba(176, 140, 87, 0.14); }
.tcard-reserve { width: 100%; padding: 10px 12px; border: 0; border-radius: 10px; background: #b08c57;
  color: #1a1206; font: 600 13px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; cursor: pointer; }
.tcard-when { margin: 0; color: #d8bd8f; font-size: 12px; text-align: center; } .tcard-when:empty { display: none; }
.tcard-reserve:hover:not(:disabled) { background: #c39d63; } .tcard-reserve:disabled {
  background: #2a2a3a; color: #7c7c92; cursor: not-allowed; }
.tcard-close:focus-visible, .tcard-reserve:focus-visible { outline: 2px solid #e6c88f; outline-offset: 2px; }
`;

/** Couleur numérique `0xrrggbb` (ou chaîne CSS) → valeur CSS. */
function colorToCss(value) {
  if (typeof value === 'number') return `#${value.toString(16).padStart(6, '0')}`;
  return typeof value === 'string' && value ? value : '#ffffff';
}

/**
 * Crée la fiche d'une table et son panneau latéral.
 * @param {{ container?: HTMLElement, onReserve?: (table: Object) => void, onClose?: () => void,
 *   onTrySeat?: (table: Object) => void, describeBooking?: (table: Object) => { line: string, blocked?: string } }}
 *   [options] Conteneur, réservation, fermeture (× ou Échap), essai de la place, et créneau visé (« pour ce
 *   soir à 20h30 · 2 couverts ») avec, le cas échéant, la raison qui empêche de réserver.
 * @returns {{ element: HTMLElement, open: (table: Object) => void, close: () => void,
 *   isOpen: () => boolean }} Fiche montée et son API.
 */
export function createTableCard({ container, onReserve, onClose, onTrySeat, describeBooking } = {}) {
  const host = container || document.body;
  const uid = `tcard-${++cardCounter}`;
  let currentTable = null;
  let previousFocus = null;

  const element = document.createElement('aside');
  element.className = 'tcard';
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'false');
  element.setAttribute('aria-labelledby', `${uid}-title`);
  element.hidden = true;
  element.innerHTML = `
    <style>${STYLE_TEXT}</style>
    <header class="tcard-head">
      <h2 class="tcard-title" id="${uid}-title"></h2>
      <button class="tcard-close" type="button" aria-label="Fermer la fiche de table">×</button>
    </header>
    <div class="tcard-body">
      <dl class="tcard-facts"></dl>
    </div>
    <footer class="tcard-foot">
      <button class="tcard-try" type="button">🪑 M’asseoir pour voir la vue</button>
      <p class="tcard-when"></p>
      <button class="tcard-reserve" type="button">Réserver cette table</button>
    </footer>
  `;

  const title = element.querySelector('.tcard-title');
  const closeButton = element.querySelector('.tcard-close');
  const facts = element.querySelector('.tcard-facts');
  const reserveButton = element.querySelector('.tcard-reserve');
  const tryButton = element.querySelector('.tcard-try');
  const when = element.querySelector('.tcard-when');
  element.querySelector('.tcard-body').appendChild(createMenuList());

  /** Ajoute une paire terme / valeur aux caractéristiques. */
  function appendFact(term, value) {
    const dt = document.createElement('dt');
    dt.textContent = term;
    const dd = document.createElement('dd');
    if (value instanceof HTMLElement) dd.appendChild(value);
    else dd.textContent = value;
    facts.append(dt, dd);
  }

  /** Reconstruit intégralement le contenu pour la table fournie, sans réutiliser l'ancien. */
  function render(table) {
    const id = table.id === null || table.id === undefined ? 'Table' : String(table.id);
    const zone = ZONE_LABELS_FR[table.zone] || 'Salle';
    const capacity = Number.isFinite(table.capacity)
      ? `${table.capacity} ${table.capacity === 1 ? 'place' : 'places'}`
      : '';
    title.textContent = [id, zone, capacity].filter(Boolean).join(' · ');

    facts.replaceChildren();
    appendFact('Emplacement', zone);
    appendFact('Capacité', capacity || 'Non précisée');

    const features = (Array.isArray(table.features) ? table.features : [])
      .map((feature) => FEATURE_LABELS_FR[feature])
      .filter(Boolean);
    appendFact('Caractéristiques', features.length > 0 ? features.join(' · ') : 'Aucune');

    const color = colorToCss(STATUS_COLORS[table.status]);
    const status = Object.assign(document.createElement('span'), { className: 'tcard-status' });
    const dot = Object.assign(document.createElement('span'), { className: 'tcard-dot' });
    status.style.color = dot.style.background = color;
    status.append(dot, STATUS_LABELS_FR[table.status] || 'Statut inconnu');
    appendFact('Statut', status);

    const booking = table.status === TABLE_STATUS.AVAILABLE ? describeBooking?.(table) : null;
    when.textContent = booking?.line ?? '';
    reserveButton.disabled = table.status !== TABLE_STATUS.AVAILABLE || Boolean(booking?.blocked);
    reserveButton.textContent = booking?.blocked || RESERVE_LABELS[table.status] || 'Indisponible';
  }

  /** Ferme la fiche et rend le focus à l'élément précédent. */
  function close() {
    if (element.hidden) return;
    element.hidden = true;
    document.removeEventListener('keydown', handleKeydown);
    const target = previousFocus;
    previousFocus = null;
    if (target && target.isConnected && typeof target.focus === 'function') target.focus();
  }

  /** Fermeture demandée par l'utilisateur : ferme puis prévient l'appelant. */
  function requestClose() {
    close();
    if (typeof onClose === 'function') onClose();
  }

  /** Ferme la fiche sur la touche Échap. */
  const handleKeydown = (event) => event.key === 'Escape' && !element.hidden && requestClose();

  /** Ouvre la fiche sur une table et reconstruit son contenu à chaque appel. */
  function open(table) {
    if (!table || typeof table !== 'object') return;
    if (element.hidden) {
      previousFocus = document.activeElement;
      document.addEventListener('keydown', handleKeydown);
    }
    currentTable = table;
    render(table);
    element.hidden = false;
    closeButton.focus();
  }

  /** Indique si la fiche est actuellement visible. */
  const isOpen = () => !element.hidden;

  closeButton.addEventListener('click', requestClose);
  tryButton.addEventListener('click', () => {
    const table = currentTable;
    close();
    if (table && typeof onTrySeat === 'function') onTrySeat(table);
  });
  reserveButton.addEventListener('click', () => {
    if (currentTable && typeof onReserve === 'function') onReserve(currentTable);
  });

  host.appendChild(element);
  return { element, open, close, isOpen };
}
