/**
 * @file    src/ui/auth-panel.mjs
 * @brief   Écran d'accueil : connexion Supabase ou visite en invité (mode démo hors-ligne).
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    Affiche le formulaire ; la logique d'authentification est injectée par l'appelant.
 */

/**
 * Affiche le panneau et résout quand l'utilisateur a choisi un mode.
 * @param {HTMLElement} container Conteneur plein écran (`#auth-root`).
 * @param {{ onSignIn: (email: string, password: string) => Promise<{ error?: { message: string } }>,
 *   onGuest: () => void, signInAvailable?: boolean }} handlers Actions injectées.
 * @returns {void}
 */
export function renderAuthPanel(container, { onSignIn, onGuest, signInAvailable = true }) {
  container.innerHTML = `
    <form class="auth-panel" novalidate>
      <p class="auth-kicker">Barcelona · Passeig de Gràcia</p>
      <h2>El Nacional <small>Restaurant XR</small></h2>
      <p class="auth-lead">Entrez dans la salle, choisissez votre table, réservez — à l'écran, en VR ou en AR.</p>
      <button type="button" id="auth-guest" class="auth-primary">Entrer en invité</button>
      <div class="auth-sep"><span>ou avec un compte</span></div>
      <input id="auth-email" type="email" autocomplete="email" placeholder="Email" />
      <input id="auth-password" type="password" autocomplete="current-password" placeholder="Mot de passe" />
      <button type="submit" id="auth-signin" class="auth-secondary">Se connecter</button>
      <p id="auth-error" role="alert"></p>
    </form>
  `;

  const form = container.querySelector('form');
  const errorLine = container.querySelector('#auth-error');
  const signInButton = container.querySelector('#auth-signin');

  if (!signInAvailable) {
    signInButton.disabled = true;
    errorLine.textContent = 'Serveur injoignable : le mode invité reste disponible hors-ligne.';
  }

  container.querySelector('#auth-guest').addEventListener('click', () => onGuest());

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = container.querySelector('#auth-email').value.trim();
    const password = container.querySelector('#auth-password').value;
    if (!email || !password) {
      errorLine.textContent = 'Email et mot de passe requis.';
      return;
    }
    signInButton.disabled = true;
    signInButton.textContent = 'Connexion…';
    const { error } = await onSignIn(email, password);
    signInButton.disabled = false;
    signInButton.textContent = 'Se connecter';
    errorLine.textContent = error ? error.message : '';
  });
}
