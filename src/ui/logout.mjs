/**
 * @file    src/ui/logout.mjs
 * @brief   Pastille de session : utilisateur courant, mode (compte / invité) et sortie.
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    Affiche qui réserve et permet de changer de compte ; recharge la page à la sortie.
 */

import { escapeHtml } from './escape-html.mjs';

/**
 * Crée la pastille de session.
 * @param {HTMLElement} container Parent DOM.
 * @param {{ label: string, signOut?: () => Promise<void> }} user Utilisateur de la session.
 * @param {{ mode: string }} store Magasin actif (pour afficher « temps réel » ou « local »).
 * @param {() => void} onLeave Rappel exécuté avant rechargement (oubli du mode invité).
 * @returns {HTMLElement} La pastille insérée.
 */
export function createLogoutButton(container, user, store, onLeave = () => {}) {
  const chip = document.createElement('div');
  chip.id = 'session-chip';
  chip.innerHTML = `
    <span class="session-dot ${store.mode === 'supabase' ? 'is-live' : 'is-local'}"></span>
    <span class="session-label">${escapeHtml(user.label)}</span>
    <span class="session-mode">${store.mode === 'supabase' ? 'Supabase · temps réel' : 'local · multi-onglets'}</span>
    <button type="button">${user.signOut ? 'Déconnexion' : 'Changer'}</button>`;

  chip.querySelector('button').addEventListener('click', async (event) => {
    event.currentTarget.disabled = true;
    await user.signOut?.();
    onLeave();
    window.location.reload();
  });

  container.appendChild(chip);
  return chip;
}
