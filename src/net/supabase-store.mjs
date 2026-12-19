/**
 * @file    src/net/supabase-store.mjs
 * @brief   Magasin de réservations Supabase : lecture, réservation et temps réel (Postgres Changes).
 * @author  Wassim Hajji (réservation) · Slim Selmi (temps réel) — regroupés le 2026-12-18
 * @date    2026-12-18
 * @role    Implémente le contrat du magasin local au-dessus de Supabase. Chargé dynamiquement :
 *          sans réseau, l'application démarre quand même (le client vient d'esm.sh).
 */

import { rowsAt } from './slot-occupancy.mjs';
import { computeTableStates } from './table-states.mjs';
import { toBackendId, toCatalogueId } from './table-ids.mjs';

/** Ligne de la base → ligne avec créneau (`date`, `time` au format HH:MM). */
const withSlot = (row) => ({
  ...row,
  date: row.service_date ?? undefined,
  time: row.service_time?.slice(0, 5),
});
/** Créneau d'une ligne, ou rien si elle n'en a pas. */
const slotOf = (row) =>
  row?.service_date ? { date: row.service_date, time: row.service_time.slice(0, 5) } : {};

/**
 * Crée le magasin Supabase.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase Client déjà construit.
 * @returns {{ mode: 'supabase', fetchStates: Function, reserve: Function, cancel: Function,
 *   subscribe: Function }} Magasin distant.
 */
export function createSupabaseStore(supabase) {
  return {
    mode: 'supabase',

    async fetchStates(slot) {
      let query = supabase
        .from('reservations')
        .select('table_id, status, service_date, service_time')
        .in('status', ['confirmed', 'occupied']);
      if (slot) query = query.eq('service_date', slot.date);
      const { data, error } = await query;
      if (error) throw new Error(`Lecture des réservations impossible : ${error.message}`);
      return computeTableStates(rowsAt((data ?? []).map(withSlot), slot));
    },

    async reserve(tableId, { date, time, party } = {}) {
      const backendId = toBackendId(tableId);
      if (backendId === null) return { error: 'Table inconnue.' };

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user) return { error: 'Vous devez être connecté pour réserver.' };

      // Contrôle défensif côté client ; l'unicité réelle doit être garantie par une
      // contrainte en base (voir docs/BACKEND.md), sinon deux clics simultanés passent.
      let query = supabase
        .from('reservations')
        .select('service_date, service_time')
        .eq('table_id', backendId)
        .in('status', ['confirmed', 'occupied']);
      if (date) query = query.eq('service_date', date);
      const { data: existing } = await query;
      if (rowsAt((existing ?? []).map(withSlot), date ? { date, time } : undefined).length > 0)
        return { error: 'Cette table est déjà réservée à ce moment-là.' };

      // Aucun e-mail en base : la lecture des réservations est publique (colorer la salle).
      const row = { table_id: backendId, user_id: user.id };
      if (date) Object.assign(row, { service_date: date, service_time: time, party_size: party });
      const { error } = await supabase.from('reservations').insert(row);
      // 23P01 : la contrainte d'exclusion `no_overlapping_booking` a refusé un chevauchement
      // simultané (23505 : ancien index unique, une seule réservation active par table).
      if (error?.code === '23P01' || error?.code === '23505')
        return { error: 'Cette table vient d’être réservée par quelqu’un d’autre.' };
      if (error) return { error: 'La réservation a échoué. Réessayez.' };
      return { success: true };
    },

    /** Réservations actives d'une date ; `mine` compare l'auteur au compte connecté (aucun e-mail lu). */
    async fetchDay(date) {
      const [{ data, error }, { data: who }] = await Promise.all([
        supabase
          .from('reservations')
          .select('table_id, service_time, party_size, user_id')
          .eq('service_date', date)
          .in('status', ['confirmed', 'occupied']),
        supabase.auth.getUser(),
      ]);
      if (error) throw new Error(`Lecture du planning impossible : ${error.message}`);
      return (data ?? []).map((r) => ({
        tableId: toCatalogueId(r.table_id),
        time: r.service_time.slice(0, 5),
        party: r.party_size,
        mine: Boolean(who?.user) && r.user_id === who.user.id,
      }));
    },

    async cancel(tableId, slot) {
      let query = supabase
        .from('reservations')
        .update({ status: 'cancelled' })
        .eq('table_id', toBackendId(tableId))
        .eq('status', 'confirmed');
      if (slot) query = query.eq('service_date', slot.date).eq('service_time', slot.time);
      const { error } = await query;
      return error ? { error: error.message } : { success: true };
    },

    subscribe(onChange) {
      const channel = supabase
        .channel('reservations-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, (payload) => {
          onChange({
            eventType: payload.eventType,
            tableId: toCatalogueId(payload.new?.table_id ?? payload.old?.table_id),
            status: payload.new?.status,
            ...slotOf(payload.new ?? payload.old),
          });
        })
        .subscribe();
      return () => supabase.removeChannel(channel);
    },
  };
}
