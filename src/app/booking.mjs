/**
 * @file    src/app/booking.mjs
 * @brief   Parcours de réservation : créneau choisi, salle et lumière de ce moment-là, réservation,
 *          confirmation (agenda, annulation).
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Composition : le créneau pilote la synchronisation (tables prises, convives assis) et la
 *          lumière (midi ou soir) ; la session (Supabase ou invité) s'ouvre sans bloquer le rendu.
 *          `?slot=AAAA-MM-JJTHH:MM` impose un créneau (démonstration, tests).
 */

import { TABLE_STATUS } from '../config/constants.mjs';
import { createReservationSync } from '../net/reservation-sync.mjs';
import { forgetGuest, openReservationSession } from '../net/session.mjs';
import { defaultSlot, formatDate, formatSlot, hourOf, serviceOf } from '../net/slots.mjs';
import { nextFreeTime, planTableDay } from '../net/table-day.mjs';
import { createDaylight } from '../render/daylight.mjs';
import { createBookingConfirmation } from '../ui/booking-confirmation.mjs';
import { createLogoutButton } from '../ui/logout.mjs';
import { createSlotPicker } from '../ui/slot-picker.mjs';
import { toast } from '../ui/toast.mjs';

/** Créneau imposé par l'adresse (`?slot=2026-12-20T13:00`), s'il est valide. */
function slotFromUrl() {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(
    new URLSearchParams(location.search).get('slot') ?? ''
  );
  return match && serviceOf(match[2]) ? { date: match[1], time: match[2] } : null;
}

/**
 * Crée le parcours de réservation.
 * @param {{ scene: object, renderer: object, lights: object, setBloom?: (strength: number) => void, tablesGroup: import('three').Group,
 *   panel: HTMLElement, authRoot: HTMLElement, preferences: { refresh: () => void, partySize: () => number },
 *   onStatusChange: (id: string, status: string) => void, onPlanChange?: () => void }} deps Scène, lumières, tables, panneau
 *   d'accueil du sélecteur, racine d'authentification, préférences et rappel de changement de table.
 * @returns {{ reserve: (table: object) => Promise<boolean>, describeBooking: (table: object) => object,
 *   planDay: (table: object) => Promise<object|null>, setSlot: (slot: object) => Promise<void>, slot: () => object, light: () => number,
 *   update: (dt: number) => void }} Parcours.
 */
export function createBooking({
  scene,
  renderer,
  lights,
  setBloom,
  tablesGroup,
  panel,
  authRoot,
  preferences,
  onStatusChange,
  onPlanChange = () => {},
}) {
  let slot = slotFromUrl() ?? defaultSlot(new Date());
  /** @type {ReturnType<typeof createReservationSync>|null} */
  let sync = null;

  const daylight = createDaylight({ scene, renderer, lights, setBloom });
  daylight.setHour(hourOf(slot));

  /** Résumé du créneau : remplissage de la salle et tables libres assez grandes pour le groupe. */
  function describe() {
    const tables = tablesGroup.children
      .map((c) => c.userData)
      .filter((t) => t.status !== TABLE_STATUS.UNAVAILABLE);
    const party = preferences.partySize();
    const busy = tables.filter((t) => t.status !== TABLE_STATUS.AVAILABLE).length;
    const free = tables.filter((t) => t.status === TABLE_STATUS.AVAILABLE && t.capacity >= party).length;
    picker.describe({ free, fill: tables.length ? busy / tables.length : 0 });
  }

  async function setSlot(next) {
    slot = { ...next };
    picker.set(slot);
    daylight.setHour(hourOf(slot));
    await sync?.setSlot(slot);
    preferences.refresh();
    describe();
  }

  const picker = createSlotPicker({
    container: panel.querySelector('.pref-panel') ?? panel,
    slot,
    onChange: (next) => void setSlot(next),
  });
  panel.addEventListener('change', (event) => event.target.closest('.pref-panel') && describe());

  const confirmation = createBookingConfirmation({
    onCancel: async (booking) => {
      const table = tablesGroup.children.find((c) => c.userData.id === booking.tableId)?.userData;
      const result = table && sync ? await sync.cancel(table) : { error: 'Réservation introuvable.' };
      toast(result.success ? `Réservation de la table ${booking.tableId} annulée.` : result.error, {
        tone: result.success ? 'info' : 'error',
      });
      preferences.refresh();
      describe();
      return Boolean(result.success);
    },
  });

  void openReservationSession({ authRoot }).then(async ({ store, user }) => {
    createLogoutButton(document.body, user, store, () => forgetGuest());
    sync = createReservationSync({
      store,
      tablesGroup,
      slot,
      onStatusChange: (id, status) => {
        onStatusChange(id, status);
        preferences.refresh();
      },
      onAnyChange: () => onPlanChange(),
    });
    await sync.start();
    preferences.refresh();
    describe();
  });

  return {
    /** Réservation commune à l'écran, à l'essai de place, à la VR (gâchette) et à l'AR. */
    async reserve(table) {
      if (!sync) return false;
      const party = preferences.partySize();
      const result = await sync.reserve(table, party);
      if (result.success) {
        toast(`Table ${table.id} réservée pour ${formatSlot(slot)} (${party} couverts).`, {
          tone: 'success',
        });
        confirmation.open({ tableId: table.id, slot: { ...slot }, party });
      } else toast(result.error, { tone: 'error' });
      preferences.refresh();
      describe();
      return Boolean(result.success);
    },

    describeBooking(table) {
      const party = preferences.partySize();
      const line = `Pour ${formatSlot(slot)} · ${party} couverts`;
      return table.capacity < party ? { line, blocked: `Trop petite pour ${party}` } : { line };
    },

    /** Planning du jour de la table, pour sa fiche (heures libres, réservées, prochaine heure libre). */
    async planDay(table) {
      if (!sync) return null;
      const { date, time } = slot;
      const services = planTableDay({
        tableId: table.id,
        catalogue: sync.catalogue(),
        date,
        rows: await sync.fetchDay(date),
      });
      return { dateLabel: formatDate(date), current: time, services, next: nextFreeTime(services, time) };
    },

    setSlot,
    slot: () => ({ ...slot }),
    /** Part de jour de la lumière affichée (0 nuit, 1 plein jour). */
    light: () => daylight.amount(),
    update: (dt) => daylight.update(dt),
  };
}
