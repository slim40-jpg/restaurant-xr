/**
 * @file    src/net/supabase-store.mjs
 * @brief   Magasin de réservations Supabase : lecture, réservation et temps réel (Postgres Changes).
 * @author  Wassim Hajji (réservation) · Slim Selmi (temps réel) — regroupés le 2026-12-18
 * @date    2026-12-18
 * @role    Implémente le contrat du magasin local au-dessus de Supabase. Chargé dynamiquement :
 *          sans réseau, l'application démarre quand même (le client vient d'esm.sh).
 */

import { computeTableStates } from './table-states.mjs';
import { toBackendId, toCatalogueId } from './table-ids.mjs';

/**
 * Crée le magasin Supabase.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase Client déjà construit.
 * @returns {{ mode: 'supabase', fetchStates: Function, reserve: Function, cancel: Function,
 *   subscribe: Function }} Magasin distant.
 */
export function createSupabaseStore(supabase) {
  return {
    mode: 'supabase',

    async fetchStates() {
      const { data, error } = await supabase
        .from('reservations')
        .select('table_id, status')
        .in('status', ['confirmed', 'occupied']);
      if (error) throw new Error(`Lecture des réservations impossible : ${error.message}`);
      return computeTableStates(data);
    },

    async reserve(tableId) {
      const backendId = toBackendId(tableId);
      if (backendId === null) return { error: 'Table inconnue.' };

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user) return { error: 'Vous devez être connecté pour réserver.' };

      // Contrôle défensif côté client ; l'unicité réelle doit être garantie par une
      // contrainte en base (voir docs/BACKEND.md), sinon deux clics simultanés passent.
      const { data: existing } = await supabase
        .from('reservations')
        .select('id')
        .eq('table_id', backendId)
        .in('status', ['confirmed', 'occupied'])
        .maybeSingle();
      if (existing) return { error: 'Cette table est déjà réservée.' };

      const { error } = await supabase
        .from('reservations')
        .insert({ table_id: backendId, user_id: user.id, guest_name: user.email });
      // 23505 : l'index unique `one_active_reservation_per_table` a refusé un doublon simultané.
      if (error?.code === '23505')
        return { error: 'Cette table vient d’être réservée par quelqu’un d’autre.' };
      if (error) return { error: 'La réservation a échoué. Réessayez.' };
      return { success: true };
    },

    async cancel(tableId) {
      const { error } = await supabase
        .from('reservations')
        .update({ status: 'cancelled' })
        .eq('table_id', toBackendId(tableId))
        .eq('status', 'confirmed');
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
          });
        })
        .subscribe();
      return () => supabase.removeChannel(channel);
    },
  };
}
