/**
 * @file    src/ui/admin-rows.mjs
 * @brief   Rendu HTML d'une réservation dans l'historique d'administration.
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    Fonctions pures, séparées du client Supabase pour être testées sous Node (anti-XSS).
 */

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
