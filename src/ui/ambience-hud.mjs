/**
 * @file    src/ui/ambience-hud.mjs
 * @brief   Pastilles d'ambiance : activation du son spatial et fréquentation de la salle en direct.
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    Le son exige un geste utilisateur (politique des navigateurs) : ce bouton le fournit.
 */

/**
 * Crée les pastilles.
 * @param {{ container: HTMLElement, onToggleSound: () => Promise<boolean> }} options Conteneur et bascule du son.
 * @returns {{ setStats: (stats: { diners: number, free: number, staff: number }) => void }} Pastilles.
 */
export function createAmbienceHud({ container, onToggleSound }) {
  const stats = document.createElement('span');
  stats.className = 'ambience-clock';
  stats.setAttribute('aria-live', 'off');

  const sound = document.createElement('button');
  sound.type = 'button';
  sound.textContent = '🔈 Activer le son de la salle';
  sound.setAttribute('aria-pressed', 'false');
  sound.addEventListener('click', async () => {
    const on = await onToggleSound();
    sound.textContent = on ? '🔊 Son spatial actif' : '🔈 Activer le son de la salle';
    sound.setAttribute('aria-pressed', String(on));
  });

  container.append(stats, sound);

  return {
    setStats({ diners, free, staff }) {
      stats.textContent = `🍽 ${diners} convives · ${staff} en service · ${free} table${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''}`;
    },
  };
}
