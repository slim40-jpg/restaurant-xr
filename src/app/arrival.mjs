/**
 * @file    src/app/arrival.mjs
 * @brief   Arrivée cinématique : plan large depuis le trottoir d'en face, puis entrée par la porte.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Pendant la carte d'accueil, la caméra glisse le long de la rue ; au clic, elle traverse
 *          le jardin, attend que la porte s'ouvre et s'arrête dans la salle. Passable à tout moment ;
 *          avec « moins d'animations », rien ne bouge et le visiteur reste devant la porte.
 */

import { createGlide, prefersReducedMotion } from '../interaction/camera-glide.mjs';
import { createCinema } from '../ui/cinema.mjs';

const FACADE = [7, 2.6, 7];

/** Plan large d'attente : travelling latéral sur le trottoir d'en face, aller-retour de 36 s. */
export const STREET_DRIFT = Object.freeze([
  { t: 0, pos: [3.5, 1.75, 27.4], look: FACADE },
  { t: 18, pos: [10.5, 1.75, 27.4], look: FACADE },
  { t: 36, pos: [3.5, 1.75, 27.4], look: FACADE },
]);

/** Pose finale : juste passé la porte, la salle entière devant soi. */
export const ARRIVAL_END = Object.freeze({ pos: [6.3, 1.65, 4.6], look: [-3, 1.4, -2] });

/**
 * Entrée : portillon de la haie, allée du jardin, pause devant la porte (elle s'ouvre à 2,2 m),
 * puis l'intérieur. Les clés suivent le passage du piéton (x ≈ 7,1..8,5 au portillon, 6,1..7,9 à la porte).
 */
export const ENTRY_KEYS = Object.freeze([
  { t: 3, pos: [7.8, 2.3, 21.5], look: [7.4, 1.9, 7] },
  { t: 5.5, pos: [7.8, 1.8, 15.5], look: [7.2, 1.7, 7] },
  { t: 8, pos: [7.3, 1.65, 9.4], look: [7, 1.6, 6] },
  { t: 9.2, pos: [7.3, 1.65, 9.1], look: [7, 1.6, 6] },
  { t: 11, pos: [7, 1.65, 6], look: [2, 1.5, 1] },
  { t: 12.5, pos: ARRIVAL_END.pos, look: ARRIVAL_END.look },
]);

/**
 * Crée l'arrivée.
 * @param {{ camera: import('three').Camera, walkMode: { enable: () => void, disable: () => void,
 *   lookFrom: (pos: number[], target: number[]) => void }, caption: () => string }} deps
 *   `caption` donne la ligne du créneau (« Ce soir, 20h30 »).
 * @returns {{ idle: () => void, play: (onDone: () => void) => void, skip: () => void,
 *   update: (dt: number) => boolean, playing: () => boolean }} Arrivée.
 */
export function createArrival({ camera, walkMode, caption }) {
  const glide = createGlide({ camera });
  const still = prefersReducedMotion();
  const cinema = createCinema({ onSkip: () => glide.finish() });
  let entering = false;

  return {
    /** Plan d'attente derrière la carte d'accueil. */
    idle() {
      if (still) return;
      walkMode.disable();
      glide.play(STREET_DRIFT, { loop: true });
    },
    /** Entrée dans le restaurant ; `onDone` quand le visiteur a la main. */
    play(onDone) {
      if (still) return onDone();
      const from = { pos: camera.position.toArray(), look: FACADE };
      entering = true;
      cinema.show(caption());
      glide.play([{ t: 0, ...from }, ...ENTRY_KEYS], {
        onDone: () => {
          entering = false;
          cinema.hide();
          walkMode.lookFrom(ARRIVAL_END.pos, ARRIVAL_END.look);
          walkMode.enable();
          onDone();
        },
      });
    },
    skip: () => glide.finish(),
    update: (dt) => glide.update(dt),
    playing: () => entering,
  };
}
