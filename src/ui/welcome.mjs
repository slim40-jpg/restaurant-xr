/**
 * @file    src/ui/welcome.mjs
 * @brief   Carte d'accueil : comment se déplacer, et entrée avec ou sans le son (geste requis par le navigateur).
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Le client arrive sur le trottoir, devant la porte : on lui explique la visite en trois gestes.
 */

const STYLE = `
.welcome { position: fixed; inset: 0; z-index: 400; display: grid; place-items: center;
  background: radial-gradient(ellipse at center, rgba(10, 8, 6, 0.35), rgba(10, 8, 6, 0.75)); }
.welcome[hidden] { display: none; }
.welcome-card { width: min(460px, calc(100vw - 32px)); padding: 26px 26px 20px; border-radius: 18px; color: #f3ead9;
  border: 1px solid rgba(201, 161, 74, 0.6); background: linear-gradient(180deg, #19130e, #0f0c09);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.6); font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
.welcome-card h1 { margin: 0; font: 600 26px/1.2 Georgia, serif; letter-spacing: 0.02em; }
.welcome-card p { margin: 6px 0 14px; color: #cdbd9c; }
.welcome-card ul { margin: 0 0 18px; padding: 0; list-style: none; display: grid; gap: 7px; }
.welcome-card li { display: flex; gap: 10px; } .welcome-card kbd { padding: 1px 6px; border-radius: 5px;
  border: 1px solid #6b5a3c; background: #231b12; font: 12px ui-monospace, monospace; }
.welcome-card .row { display: flex; gap: 10px; }
.welcome-card button { flex: 1; padding: 11px 12px; border-radius: 11px; cursor: pointer; font: 600 14px system-ui, sans-serif;
  border: 1px solid #c9a14a; background: transparent; color: #f3ead9; }
.welcome-card button.primary { background: #c9a14a; color: #1a1206; }
`;

/**
 * Affiche la carte d'accueil.
 * @param {{ onEnter: (withSound: boolean) => void }} options Rappel à l'entrée.
 * @returns {{ element: HTMLElement }} Carte montée.
 */
export function createWelcome({ onEnter }) {
  const element = document.createElement('div');
  element.className = 'welcome';
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'true');
  element.setAttribute('aria-labelledby', 'welcome-title');
  element.innerHTML = `<style>${STYLE}</style>
    <div class="welcome-card">
      <h1 id="welcome-title">El Nacional</h1>
      <p>Vous êtes devant la porte. Entrez, flânez entre les tables, asseyez-vous pour juger de la vue,
        puis réservez la place qui vous plaît.</p>
      <ul>
        <li><span>🖱️</span><span><b>Glissez</b> pour regarder autour de vous.</span></li>
        <li><span>⌨️</span><span><kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd>, <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> ou les flèches pour marcher, <kbd>Maj</kbd> pour presser le pas.</span></li>
        <li><span>👆</span><span><b>Cliquez le sol</b> pour y aller, <b>une table</b> pour la découvrir, <b>une porte</b> pour l’ouvrir.</span></li>
        <li><span>🪑</span><span>Sur une table libre : <b>« M’asseoir pour voir la vue »</b>, et écoutez la salle.</span></li>
      </ul>
      <div class="row">
        <button type="button" class="welcome-silent" data-sound="0">Entrer sans le son</button>
        <button type="button" class="primary" data-sound="1">Entrer avec la musique 🎷</button>
      </div>
    </div>`;
  element.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-sound]');
    if (!button) return;
    element.hidden = true;
    onEnter(button.dataset.sound === '1');
  });
  document.body.appendChild(element);
  element.querySelector('.primary').focus();
  return { element };
}
