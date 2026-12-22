/**
 * @file    src/ui/declutter.mjs
 * @brief   Écran plus calme : boutons XR masqués quand le navigateur ne les sert pas, aide qui s'efface.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Un visiteur sans casque ne voit plus « VR NOT SUPPORTED » ; l'aide de navigation
 *          disparaît dès qu'il a fait un pas ou après quelques secondes.
 */

/** Textes des boutons three.js quand l'immersion est impossible ici. */
export const XR_UNAVAILABLE = /NOT SUPPORTED|NOT ALLOWED|NOT AVAILABLE|NEEDS HTTPS/i;

/** Délai avant que l'aide de navigation ne s'efface d'elle-même. */
export const HINT_MS = 12000;

/**
 * Suit l'état d'un bouton d'entrée VR/AR : `data-xr="off"` le masque (voir styles/showcase.css).
 * @param {HTMLElement} element Bouton créé par VRButton ou ARButton.
 * @returns {HTMLElement} Le même bouton, habillé.
 */
export function dressXrEntry(element) {
  element.classList.add('xr-entry');
  const sync = () => {
    element.dataset.xr = XR_UNAVAILABLE.test(element.textContent ?? '') ? 'off' : 'on';
  };
  sync();
  if (typeof MutationObserver === 'function') {
    new MutationObserver(sync).observe(element, { childList: true, characterData: true, subtree: true });
  }
  return element;
}

/** Clé du dépliage des filtres « Trouver une place », gardé d'une visite à l'autre. */
export const FOLD_KEY = 'rxr-filters-open';

/**
 * Replie les filtres du panneau de réservation sous leur titre : le créneau reste visible.
 * @param {HTMLElement|null} section Panneau `.pref-panel` (le sélecteur de créneau est en tête).
 * @param {Storage|null} [storage] Mémoire du choix (localStorage par défaut).
 * @returns {{ setOpen: (open: boolean) => void }|null} Commande, ou `null` sans panneau.
 */
export function foldFilters(section, storage = globalThis.localStorage ?? null) {
  const title = section?.querySelector('.pref-title');
  if (!title) return null;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pref-fold';
  button.textContent = title.textContent;
  title.replaceChildren(button);
  const setOpen = (open) => {
    section.classList.toggle('is-folded', !open);
    button.setAttribute('aria-expanded', String(open));
    storage?.setItem(FOLD_KEY, open ? '1' : '0');
  };
  setOpen(storage?.getItem(FOLD_KEY) === '1');
  button.addEventListener('click', () => setOpen(section.classList.contains('is-folded')));
  return { setOpen };
}

/**
 * Efface l'aide de navigation au premier déplacement ou après `HINT_MS`.
 * @param {HTMLElement|null} hint Pastille d'aide.
 * @returns {() => void} Démarre le compte à rebours (appelé quand le visiteur a la main).
 */
export function fadeHintLater(hint) {
  if (!hint) return () => {};
  const fade = () => {
    hint.classList.add('is-faded');
    window.removeEventListener('keydown', onKey);
  };
  const onKey = (event) => {
    if (/^(Key[WASDZQ]|Arrow)/.test(event.code)) setTimeout(fade, 1500);
  };
  return () => {
    window.addEventListener('keydown', onKey);
    setTimeout(fade, HINT_MS);
  };
}
