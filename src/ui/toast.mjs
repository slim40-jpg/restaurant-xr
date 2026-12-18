/**
 * @file    src/ui/toast.mjs
 * @brief   Notifications courtes non bloquantes (remplace `alert()`, qui fige une session XR).
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    Affiche un message accessible (`role=status`) qui disparaît seul.
 */

let host = null;

/** Crée le conteneur au premier appel. */
function ensureHost() {
  if (host?.isConnected) return host;
  host = document.createElement('div');
  host.id = 'toast-host';
  host.setAttribute('role', 'status');
  host.setAttribute('aria-live', 'polite');
  document.body.appendChild(host);
  return host;
}

/**
 * Affiche une notification.
 * @param {string} message Texte affiché (inséré en `textContent`, jamais interprété).
 * @param {{ tone?: 'info'|'success'|'error', duration?: number }} [options] Ton et durée en ms.
 * @returns {HTMLElement} L'élément créé.
 */
export function toast(message, { tone = 'info', duration = 3800 } = {}) {
  const item = document.createElement('div');
  item.className = `toast toast-${tone}`;
  item.textContent = message;
  ensureHost().appendChild(item);
  setTimeout(() => {
    item.classList.add('is-leaving');
    setTimeout(() => item.remove(), 400);
  }, duration);
  return item;
}
