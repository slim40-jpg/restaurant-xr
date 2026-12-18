/**
 * @file    src/ui/admin-panel.mjs
 * @brief   Historique des réservations, réservé au rôle `admin`.
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    Affiche les réservations Supabase ; toute donnée utilisateur est échappée (anti-XSS).
 */

import { supabase } from '../core/supabase-client.mjs';
import { getUserRole } from '../interaction/auth.mjs';
import { renderRow } from './admin-rows.mjs';

/**
 * Affiche l'historique si l'utilisateur est administrateur.
 * @param {HTMLElement} container Conteneur cible.
 * @param {string} userId Identifiant Supabase de l'utilisateur connecté.
 * @returns {Promise<void>}
 */
export async function renderAdminPanel(container, userId) {
  const role = await getUserRole(userId);
  if (role !== 'admin') {
    container.textContent = 'Accès refusé.';
    return;
  }

  const { data: history, error } = await supabase
    .from('reservations')
    .select('id, table_id, created_at, status, guest_name, tables ( zone, capacity ), profiles ( full_name )')
    .order('created_at', { ascending: false });

  if (error) {
    container.textContent = `Erreur : ${error.message}`;
    return;
  }

  container.innerHTML = `
    <div class="admin-panel">
      <h2>Historique des réservations</h2>
      <table>
        <thead><tr><th>Date</th><th>Table</th><th>Zone</th><th>Client</th><th>Statut</th></tr></thead>
        <tbody>${history.map(renderRow).join('')}</tbody>
      </table>
    </div>`;
}
