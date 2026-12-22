/**
 * @file    src/ui/tour-card.mjs
 * @brief   Légende de la visite guidée, bouton de lancement et invitation après l'arrivée.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Affichage seul : la visite (app/tour.mjs) décide des étapes et des actions.
 *          Flèches gauche/droite pour naviguer, Échap pour quitter.
 */

import { escapeHtml } from './escape-html.mjs';

const INVITE_MS = 14000;

/**
 * Crée la légende (masquée), le bouton de la barre d'ambiance et l'invitation.
 * @param {{ toolbar: HTMLElement, onLaunch: () => void, onAction: (id: string) => void }} deps
 *   `onAction` reçoit `next`, `prev`, `end`, `seat` ou `card`.
 * @returns {{ show: (step: { index: number, total: number, title: string, text: string,
 *   actions: Array<[string, string, boolean?, boolean?]> }) => void, hide: () => void, invite: () => void }}
 *   Légende ; une action est `[id, libellé, principale, désactivée]`.
 */
export function createTourCard({ toolbar, onLaunch, onAction }) {
  const launch = document.createElement('button');
  launch.type = 'button';
  launch.className = 'tour-launch';
  launch.textContent = '✦ Visite guidée';
  launch.addEventListener('click', () => onLaunch());
  toolbar.prepend(launch);

  const card = document.createElement('section');
  card.className = 'tour';
  card.hidden = true;
  card.setAttribute('aria-label', 'Visite guidée');
  card.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-act]');
    if (button && !button.disabled) onAction(button.dataset.act);
  });

  const invite = document.createElement('div');
  invite.className = 'tour-invite';
  invite.hidden = true;
  invite.innerHTML = `<span>Première visite ?</span>
    <button type="button" data-invite="go">Suivre la visite guidée <small>1 min</small></button>
    <button type="button" data-invite="no" aria-label="Explorer seul">Explorer seul</button>`;
  let inviteTimer = 0;
  const closeInvite = () => {
    clearTimeout(inviteTimer);
    invite.hidden = true;
  };
  invite.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-invite]');
    if (!button) return;
    closeInvite();
    if (button.dataset.invite === 'go') onLaunch();
  });
  document.body.append(card, invite);

  const onKey = (event) => {
    // Plan de salle ouvert par-dessus la visite : ses touches (Échap) lui reviennent.
    if (event.target.closest?.('input, select, textarea') || document.body.classList.contains('is-plan'))
      return;
    const act = { ArrowRight: 'next', ArrowLeft: 'prev', Escape: 'end' }[event.key];
    const button = act && card.querySelector(`button[data-act="${act}"]`);
    if (!button || button.disabled) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    onAction(act);
  };

  return {
    show({ index, total, title, text, actions }) {
      closeInvite();
      const dots = Array.from(
        { length: total },
        (_, i) => `<li${i <= index ? ' class="is-done"' : ''}></li>`
      );
      card.innerHTML = `
        <ol class="tour-progress" aria-hidden="true">${dots.join('')}</ol>
        <p class="tour-index">${String(index + 1).padStart(2, '0')}<span> / ${String(total).padStart(2, '0')}</span></p>
        <h2 class="tour-title">${escapeHtml(title)}</h2>
        <p class="tour-text" aria-live="polite">${escapeHtml(text)}</p>
        <div class="tour-actions">${actions
          .map(
            ([id, label, primary, disabled]) =>
              `<button type="button" data-act="${id}"${primary ? ' class="primary"' : ''}${disabled ? ' disabled' : ''}>${escapeHtml(label)}</button>`
          )
          .join('')}</div>`;
      if (card.hidden) window.addEventListener('keydown', onKey, true);
      card.hidden = false;
      document.body.classList.add('is-touring');
      launch.setAttribute('aria-pressed', 'true');
      card.querySelector('button.primary')?.focus({ preventScroll: true });
    },
    hide() {
      card.hidden = true;
      document.body.classList.remove('is-touring');
      launch.setAttribute('aria-pressed', 'false');
      window.removeEventListener('keydown', onKey, true);
    },
    invite() {
      invite.hidden = false;
      clearTimeout(inviteTimer);
      inviteTimer = setTimeout(closeInvite, INVITE_MS);
    },
  };
}
