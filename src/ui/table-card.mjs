/**
 * @file    src/ui/table-card.mjs
 * @brief   Fiche latérale d'une table : caractéristiques, statut et menu, avec réservation explicite.
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-19
 * @role    Afficher une table cliquée sans réserver, son planning du jour (heures libres ou prises),
 *          puis laisser le client confirmer via un bouton.
 */

import {
  FEATURE_LABELS_FR,
  STATUS_COLORS,
  STATUS_LABELS_FR,
  TABLE_STATUS,
  ZONE_LABELS_FR,
} from '../config/constants.mjs';
import { createMenuList } from './menu-list.mjs';
import { STYLE_TEXT } from './table-card-style.mjs';
import { DAY_STYLE, createTableDayView } from './table-day-view.mjs';

/** Libellé du bouton de réservation selon l'état courant de la table. */
const RESERVE_LABELS = { available: 'Réserver cette table', reserved: 'Déjà réservée', occupied: 'Occupée' };

let cardCounter = 0;

/** Couleur numérique `0xrrggbb` (ou chaîne CSS) → valeur CSS. */
function colorToCss(value) {
  if (typeof value === 'number') return `#${value.toString(16).padStart(6, '0')}`;
  return typeof value === 'string' && value ? value : '#ffffff';
}

/**
 * Crée la fiche d'une table et son panneau latéral.
 * @param {{ container?: HTMLElement, onReserve?: (table: Object) => void, onClose?: () => void,
 *   onTrySeat?: (table: Object) => void, describeBooking?: (table: Object) => { line: string, blocked?: string },
 *   planDay?: (table: Object) => Promise<object|null>, onPickTime?: (table: Object, time: string) => void }}
 *   [options] Conteneur, réservation, fermeture (× ou Échap), essai de la place, et créneau visé (« pour ce
 *   soir à 20h30 · 2 couverts ») avec, le cas échéant, la raison qui empêche de réserver ; planning du
 *   jour de la table (table-day-view.mjs) et choix d'une autre heure.
 * @returns {{ element: HTMLElement, open: (table: Object) => void, close: () => void,
 *   isOpen: () => boolean, refresh: () => void }} Fiche montée et son API.
 */
export function createTableCard(options = {}) {
  const { container, onReserve, onClose, onTrySeat, describeBooking, planDay, onPickTime } = options;
  const host = container || document.body;
  const uid = `tcard-${++cardCounter}`;
  let currentTable = null;
  let previousFocus = null;
  /** Prochaine heure libre quand la table est prise au créneau choisi. */
  let nextFree = null;
  let renderToken = 0;

  const element = document.createElement('aside');
  element.className = 'tcard';
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'false');
  element.setAttribute('aria-labelledby', `${uid}-title`);
  element.hidden = true;
  element.innerHTML = `
    <style>${STYLE_TEXT}${DAY_STYLE}</style>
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
  const day = createTableDayView({ onPick: (time) => currentTable && onPickTime?.(currentTable, time) });
  element.querySelector('.tcard-body').prepend(day.element);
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
    nextFree = null;
    const token = ++renderToken;
    void planDay?.(table).then((plan) => {
      if (token !== renderToken) return; // une autre table (ou un autre créneau) a été affichée entre-temps
      day.render(plan);
      const here = plan?.services.flatMap((service) => service.times).find((t) => t.time === plan.current);
      if (here?.state === 'mine')
        return void (reserveButton.textContent = '★ Votre réservation à cette heure');
      // Prise à cette heure-là : on propose directement la prochaine heure libre de la journée.
      if (
        plan?.next &&
        table.status !== TABLE_STATUS.AVAILABLE &&
        table.status !== TABLE_STATUS.UNAVAILABLE
      ) {
        nextFree = plan.next;
        reserveButton.disabled = false;
        reserveButton.textContent = `Libre à ${plan.next.replace(':', 'h')} : choisir cette heure`;
      }
    });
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
    if (currentTable && nextFree) onPickTime?.(currentTable, nextFree);
    else if (currentTable && typeof onReserve === 'function') onReserve(currentTable);
  });

  host.appendChild(element);
  const refresh = () => !element.hidden && currentTable && render(currentTable);
  return { element, open, close, isOpen, refresh };
}
