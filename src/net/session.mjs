/**
 * @file    src/net/session.mjs
 * @brief   Ouvre la session de réservation : compte Supabase existant, connexion, ou invité.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Choisit le magasin (Supabase ou local) sans jamais bloquer l'expérience 3D :
 *          hors-ligne ou `?demo`, on entre directement en invité.
 */

import { renderAuthPanel } from '../ui/auth-panel.mjs';
import { createLocalStore } from './local-store.mjs';

const GUEST_FLAG = 'restaurant-xr:guest';
const BACKEND_TIMEOUT_MS = 4000;

/**
 * Rejette une promesse trop lente : un CDN injoignable ne doit pas figer l'accueil.
 * @template T
 * @param {Promise<T>} promise Promesse surveillée.
 * @param {number} ms Délai maximal.
 * @returns {Promise<T>} Même résultat, ou rejet après `ms`.
 */
export function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`délai de ${ms} ms dépassé`)), ms)),
  ]);
}

/**
 * Charge le client Supabase et ses magasins. Import dynamique : esm.sh n'est contacté qu'ici.
 * @returns {Promise<{ supabase: object, store: object }|null>} Backend, ou `null` s'il est injoignable.
 */
async function loadBackend() {
  try {
    const [{ supabase }, { createSupabaseStore }] = await withTimeout(
      Promise.all([import('../core/supabase-client.mjs'), import('./supabase-store.mjs')]),
      BACKEND_TIMEOUT_MS
    );
    return { supabase, store: createSupabaseStore(supabase) };
  } catch (error) {
    console.warn('[net] Backend indisponible, passage en mode invité :', error.message);
    return null;
  }
}

/**
 * Ouvre la session. Résout avec le magasin retenu et le libellé de l'utilisateur.
 * @param {{ authRoot: HTMLElement, search?: string, sessionStorage?: Storage }} options Contexte DOM.
 * @returns {Promise<{ store: object, user: { label: string, signOut?: () => Promise<void> } }>}
 */
export async function openReservationSession({
  authRoot,
  search = globalThis.location?.search ?? '',
  sessionStorage = globalThis.sessionStorage,
}) {
  const guest = () => {
    sessionStorage?.setItem(GUEST_FLAG, '1');
    return { store: createLocalStore(), user: { label: 'Invité (démo locale)' } };
  };

  if (new URLSearchParams(search).has('demo') || sessionStorage?.getItem(GUEST_FLAG) === '1') {
    return guest();
  }

  const backend = await loadBackend();
  if (backend) {
    const { data } = await backend.supabase.auth.getUser().catch(() => ({ data: {} }));
    if (data?.user) return withAccount(backend, data.user);
  }

  return new Promise((resolveSession) => {
    authRoot.style.display = 'flex';
    renderAuthPanel(authRoot, {
      signInAvailable: Boolean(backend),
      onGuest: () => {
        authRoot.style.display = 'none';
        resolveSession(guest());
      },
      onSignIn: async (email, password) => {
        const { data, error } = await backend.supabase.auth.signInWithPassword({ email, password });
        if (error) return { error };
        authRoot.style.display = 'none';
        resolveSession(withAccount(backend, data.user));
        return {};
      },
    });
  });
}

/** Session authentifiée : le libellé est l'email, la déconnexion recharge la page. */
function withAccount(backend, user) {
  return {
    store: backend.store,
    user: {
      label: user.email,
      signOut: async () => {
        await backend.supabase.auth.signOut();
      },
    },
  };
}

/** Oublie le choix « invité » (bouton « Changer de compte »). */
export function forgetGuest(sessionStorage = globalThis.sessionStorage) {
  sessionStorage?.removeItem(GUEST_FLAG);
}
