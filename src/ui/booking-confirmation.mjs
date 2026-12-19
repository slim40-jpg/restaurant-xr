/**
 * @file    src/ui/booking-confirmation.mjs
 * @brief   Confirmation de réservation : récapitulatif, ajout à l'agenda (.ics) et annulation.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Fin du parcours : le client repart avec une réservation qu'il peut garder (fichier
 *          iCalendar, lu par Google Agenda, Outlook, Calendrier Apple) ou annuler tout de suite.
 */

import { SEATING_MINUTES, formatSlot, serviceOf, toMinutes, toTime } from '../net/slots.mjs';

const RESTAURANT = 'El Nacional — Restaurant XR';

/** Échappe une valeur texte iCalendar (RFC 5545 §3.3.11). */
const icsText = (value) =>
  String(value)
    .replace(/[\\;,]/g, (c) => `\\${c}`)
    .replace(/\n/g, '\\n');

/**
 * Fichier iCalendar d'une réservation (heure locale « flottante » : celle du restaurant).
 * @param {{ tableId: string, slot: { date: string, time: string }, party: number, stamp?: Date }} booking
 *   Table, créneau, couverts et horodatage.
 * @returns {string} Contenu `.ics` (lignes CRLF).
 */
export function buildIcs({ tableId, slot, party, stamp = new Date() }) {
  const day = slot.date.replaceAll('-', '');
  const at = (minutes) => `${day}T${toTime(minutes).replace(':', '')}00`;
  const start = toMinutes(slot.time);
  const utc = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Restaurant XR//Reservation//FR',
    'BEGIN:VEVENT',
    `UID:${day}-${slot.time.replace(':', '')}-${tableId}@restaurant-xr`,
    `DTSTAMP:${utc}`,
    `DTSTART:${at(start)}`,
    `DTEND:${at(Math.min(start + SEATING_MINUTES, 23 * 60 + 59))}`,
    `SUMMARY:${icsText(`${serviceOf(slot.time)?.label ?? 'Repas'} au ${RESTAURANT} — table ${tableId}`)}`,
    `DESCRIPTION:${icsText(`Table ${tableId}, ${party} couverts. Réservation faite dans la visite 3D.`)}`,
    `LOCATION:${icsText(RESTAURANT)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

const STYLE = `
.bconf { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 260; width: min(360px, 90vw);
  padding: 18px 20px; border: 1px solid rgba(176, 140, 87, 0.6); border-radius: 16px; background: #0d0d16; color: #e8e8f0;
  font: 13px/1.5 system-ui, sans-serif; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6); text-align: center; }
.bconf[hidden] { display: none; }
.bconf h2 { margin: 0 0 4px; color: #f3e7d3; font-size: 17px; } .bconf .bconf-when { margin: 0 0 12px; color: #d8bd8f; }
.bconf .bconf-row { display: grid; gap: 8px; } .bconf button { padding: 9px 12px; border-radius: 10px; font: 600 13px system-ui, sans-serif; cursor: pointer; }
.bconf .bconf-ics { border: 0; background: #b08c57; color: #1a1206; }
.bconf .bconf-cancel { border: 1px solid #7a4040; background: transparent; color: #ffb4b4; }
.bconf .bconf-close { border: 1px solid #3a3a55; background: transparent; color: #c8c8d8; }
.bconf button:focus-visible { outline: 2px solid #e6c88f; outline-offset: 2px; }
`;

/**
 * Crée la fenêtre de confirmation.
 * @param {{ container?: HTMLElement, onCancel: (booking: object) => Promise<boolean> }} options
 *   Conteneur et annulation (renvoie `true` si elle a réussi).
 * @returns {{ element: HTMLElement, open: (booking: { tableId: string, slot: object, party: number }) => void,
 *   close: () => void }} Fenêtre montée.
 */
export function createBookingConfirmation({ container = document.body, onCancel }) {
  const element = document.createElement('div');
  element.className = 'bconf';
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', 'Réservation confirmée');
  element.hidden = true;
  element.innerHTML = `<style>${STYLE}</style>
    <h2>✓ Réservation confirmée</h2>
    <p class="bconf-when"></p>
    <div class="bconf-row">
      <button class="bconf-ics" type="button">📅 Ajouter à mon agenda</button>
      <button class="bconf-cancel" type="button">Annuler la réservation</button>
      <button class="bconf-close" type="button">Continuer la visite</button>
    </div>`;
  const when = element.querySelector('.bconf-when');
  let booking = null;

  const close = () => (element.hidden = true);

  element.querySelector('.bconf-ics').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([buildIcs(booking)], { type: 'text/calendar' }));
    const link = Object.assign(document.createElement('a'), {
      href: url,
      download: `reservation-${booking.tableId}.ics`,
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  element.querySelector('.bconf-cancel').addEventListener('click', async () => {
    if (await onCancel(booking)) close();
  });
  element.querySelector('.bconf-close').addEventListener('click', close);
  element.addEventListener('keydown', (event) => event.key === 'Escape' && close());

  container.appendChild(element);
  return {
    element,
    open(next) {
      booking = next;
      when.textContent = `Table ${next.tableId} · ${formatSlot(next.slot)} · ${next.party} couverts`;
      element.hidden = false;
      element.querySelector('.bconf-close').focus();
    },
    close,
  };
}
