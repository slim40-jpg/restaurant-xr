/**
 * @file    src/ui/auth-panel.mjs
 * @brief   Écran d'accueil : visite en invité, connexion ou création de compte (Supabase).
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-19
 * @role    Affiche le formulaire ; l'authentification est injectée par l'appelant (net/session.mjs).
 */

/** Longueur minimale du mot de passe (Supabase exige au moins 6 caractères par défaut). */
export const MIN_PASSWORD = 8;

/**
 * Vérifie le formulaire d'inscription avant tout appel réseau.
 * @param {{ email: string, password: string, confirm: string }} fields Saisie.
 * @returns {string|null} Message d'erreur, ou `null` si tout est valide.
 */
export function validateSignUp({ email, password, confirm }) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Adresse e-mail invalide.';
  if (password.length < MIN_PASSWORD) return `Mot de passe : ${MIN_PASSWORD} caractères minimum.`;
  if (password !== confirm) return 'Les deux mots de passe ne correspondent pas.';
  return null;
}

/**
 * Affiche le panneau.
 * @param {HTMLElement} container Conteneur plein écran (`#auth-root`).
 * @param {{ onSignIn: (email: string, password: string) => Promise<{ error?: { message: string } }>,
 *   onSignUp?: (fields: { name: string, email: string, password: string }) =>
 *     Promise<{ error?: { message: string }, pending?: boolean }>,
 *   onGuest: () => void, signInAvailable?: boolean }} handlers Actions injectées.
 * @returns {void}
 */
export function renderAuthPanel(container, { onSignIn, onSignUp, onGuest, signInAvailable = true }) {
  container.innerHTML = `
    <form class="auth-panel" novalidate data-mode="signin">
      <p class="auth-kicker">Barcelona · Passeig de Gràcia</p>
      <h2>El Nacional <small>Restaurant XR</small></h2>
      <p class="auth-lead">Entrez dans la salle, choisissez votre table, réservez — à l'écran, en VR ou en AR.</p>
      <button type="button" id="auth-guest" class="auth-primary">Entrer en invité</button>
      <div class="auth-sep"><span>ou avec un compte</span></div>
      <input id="auth-name" class="auth-signup-only" type="text" autocomplete="name" placeholder="Nom (facultatif)" />
      <input id="auth-email" type="email" autocomplete="email" placeholder="Email" />
      <input id="auth-password" type="password" autocomplete="current-password" placeholder="Mot de passe" />
      <input id="auth-confirm" class="auth-signup-only" type="password" autocomplete="new-password"
        placeholder="Confirmer le mot de passe" />
      <button type="submit" id="auth-signin" class="auth-secondary">Se connecter</button>
      <button type="button" id="auth-switch" class="auth-link">Pas encore de compte ? Créer un compte</button>
      <p id="auth-error" role="alert"></p>
    </form>
  `;

  const form = container.querySelector('form');
  const field = (id) => container.querySelector(`#auth-${id}`);
  const errorLine = field('error');
  const submit = field('signin');
  const switcher = field('switch');
  const signUp = () => form.dataset.mode === 'signup';

  /** Passe d'un mode à l'autre (connexion ↔ inscription). */
  function setMode(mode) {
    form.dataset.mode = mode;
    for (const input of container.querySelectorAll('.auth-signup-only')) input.hidden = mode !== 'signup';
    submit.textContent = mode === 'signup' ? 'Créer mon compte' : 'Se connecter';
    switcher.textContent =
      mode === 'signup' ? 'Déjà un compte ? Se connecter' : 'Pas encore de compte ? Créer un compte';
    field('password').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
    errorLine.textContent = '';
    errorLine.dataset.tone = '';
  }
  setMode('signin');

  if (!signInAvailable) {
    submit.disabled = true;
    switcher.hidden = true;
    errorLine.textContent = 'Serveur injoignable : le mode invité reste disponible hors-ligne.';
  }
  if (!onSignUp) switcher.hidden = true;

  field('guest').addEventListener('click', () => onGuest());
  switcher.addEventListener('click', () => setMode(signUp() ? 'signin' : 'signup'));

  const say = (text, tone = 'error') => {
    errorLine.textContent = text;
    errorLine.dataset.tone = tone;
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = field('email').value.trim();
    const password = field('password').value;
    if (!signUp() && (!email || !password)) return say('Email et mot de passe requis.');
    if (signUp()) {
      const problem = validateSignUp({ email, password, confirm: field('confirm').value });
      if (problem) return say(problem);
    }
    const label = submit.textContent;
    submit.disabled = true;
    submit.textContent = signUp() ? 'Création…' : 'Connexion…';
    const result = signUp()
      ? await onSignUp({ name: field('name').value.trim(), email, password })
      : await onSignIn(email, password);
    submit.disabled = false;
    submit.textContent = label;
    if (result.error) return say(result.error.message);
    if (result.pending) {
      setMode('signin');
      say(`Compte créé. Ouvrez le lien envoyé à ${email}, puis connectez-vous.`, 'info');
    }
  });
}
