/**
 * @file    src/ui/ambience-hud.mjs
 * @brief   Pastilles d'ambiance : son spatial de la salle, musique de fond et fréquentation en direct.
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    Le son exige un geste utilisateur (politique des navigateurs) : ces boutons le fournissent.
 */

const SOUND_LABEL = { on: '🔊 Son de la salle', off: '🔈 Activer le son de la salle' };
const MUSIC_LABEL = { on: '🎸 Musique', off: '🎸 Musique coupée' };

/**
 * Crée les pastilles.
 * @param {{ container: HTMLElement, onToggleSound: () => Promise<boolean>,
 *   onToggleMusic?: () => Promise<boolean> }} options Conteneur et bascules du son et de la musique.
 * @returns {{ setStats: (stats: { diners: number, free: number, staff: number }) => void,
 *   setSound: (sound: boolean, music: boolean) => void }} Pastilles.
 */
export function createAmbienceHud({ container, onToggleSound, onToggleMusic }) {
  const stats = document.createElement('span');
  stats.className = 'ambience-clock';
  stats.setAttribute('aria-live', 'off');

  const sound = document.createElement('button');
  sound.type = 'button';
  const music = document.createElement('button');
  music.type = 'button';
  music.className = 'ambience-music';

  function setSound(soundOn, musicOn) {
    sound.textContent = soundOn ? SOUND_LABEL.on : SOUND_LABEL.off;
    sound.setAttribute('aria-pressed', String(soundOn));
    music.textContent = musicOn ? MUSIC_LABEL.on : MUSIC_LABEL.off;
    music.setAttribute('aria-pressed', String(musicOn));
    music.hidden = !soundOn;
  }

  sound.addEventListener('click', async () => {
    const on = await onToggleSound();
    setSound(on, on && music.getAttribute('aria-pressed') === 'true');
  });
  music.addEventListener('click', async () => {
    const on = await onToggleMusic?.();
    setSound(true, Boolean(on));
  });

  setSound(false, false);
  container.append(stats, music, sound);

  return {
    setSound,
    setStats({ diners, free, staff }) {
      stats.textContent = `🍽 ${diners} convives · ${staff} en service · ${free} table${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''}`;
    },
  };
}
