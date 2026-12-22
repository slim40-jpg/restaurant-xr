/**
 * @file    src/ui/cinema.mjs
 * @brief   Bandes cinéma de l'arrivée : nom de la maison, créneau du soir et bouton « Passer ».
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Habille le travelling d'entrée ; Échap, Espace ou Entrée le passent aussi.
 */

const SKIP_KEYS = new Set(['Escape', ' ', 'Enter']);

/**
 * Crée les bandes cinéma (masquées).
 * @param {{ onSkip: () => void }} deps Rappel du bouton « Passer ».
 * @returns {{ show: (when: string) => void, hide: () => void, element: HTMLElement }} Bandes.
 */
export function createCinema({ onSkip }) {
  const element = document.createElement('div');
  element.className = 'cinema';
  element.hidden = true;
  element.innerHTML = `
    <div class="cinema-bar cinema-top"></div>
    <div class="cinema-bar cinema-bottom">
      <p class="cinema-caption" aria-live="polite">
        <span class="cinema-house">El Nacional</span>
        <em class="cinema-when"></em>
      </p>
      <button type="button" class="cinema-skip">Passer l’entrée <kbd>Échap</kbd></button>
    </div>`;
  const skip = element.querySelector('.cinema-skip');
  skip.addEventListener('click', () => onSkip());
  document.body.appendChild(element);

  const onKey = (event) => {
    if (!SKIP_KEYS.has(event.key)) return;
    event.preventDefault();
    onSkip();
  };

  return {
    element,
    show(when) {
      element.querySelector('.cinema-when').textContent = when;
      element.hidden = false;
      document.body.classList.add('is-cinema');
      window.addEventListener('keydown', onKey);
      skip.focus({ preventScroll: true });
    },
    hide() {
      element.hidden = true;
      document.body.classList.remove('is-cinema');
      window.removeEventListener('keydown', onKey);
    },
  };
}
