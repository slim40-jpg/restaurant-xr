/**
 * @file    src/ui/admin-panel.mjs
 * @brief   Historique des réservations, réservé au rôle `admin`.
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    Affiche les réservations Supabase ; toute donnée utilisateur est échappée (anti-XSS).
 */

import { supabase } from '../core/supabase-client.mjs';
import { getUserRole } from '../interaction/auth.mjs';
import { escapeHtml } from './escape-html.mjs';

/**
 * Traduit un statut de réservation en classe CSS d'état de table.
 * @param {string} status Statut Supabase (`confirmed`, `occupied`, `cancelled`).
 * @returns {'reserved'|'occupied'|'free'} Classe d'état.
 */
export function statusClass(status) {
  if (status === 'confirmed') return 'reserved';
  if (status === 'occupied') return 'occupied';
  return 'free';
}

/**
 * Construit une ligne du tableau. Chaque valeur passe par `escapeHtml` : un nom de client
 * comme `<img onerror=…>` est affiché tel quel, jamais interprété.
 * @param {object} row Réservation jointe à sa table et à son profil.
 * @returns {string} HTML sûr de la ligne.
 */
export function renderRow(row) {
  const date = new Date(row.created_at).toLocaleString('fr-FR');
  const client = row.profiles?.full_name ?? row.guest_name ?? '—';
  return `<tr>
    <td>${escapeHtml(date)}</td>
    <td>${escapeHtml(row.table_id ?? '—')}</td>
    <td>${escapeHtml(row.tables?.zone ?? '—')} · ${escapeHtml(row.tables?.capacity ?? '—')} pers.</td>
    <td>${escapeHtml(client)}</td>
    <td class="status-${statusClass(row.status)}">${escapeHtml(row.status)}</td>
  </tr>`;
}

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
