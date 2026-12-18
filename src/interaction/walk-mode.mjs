/**
 * @file    src/interaction/walk-mode.mjs
 * @brief   Visite à pied, seul mode de caméra hors casque : hauteur d'yeux, sol filtré par niveau.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Isole le câblage de la marche pour que le bootstrap reste du câblage pur. Le mode
 *          se met en pause en VR/AR (le casque pilote la caméra) et quand le client s'assoit.
 */

import { createFirstPerson } from './first-person.mjs';

/** Altitude au-delà de laquelle on considère le marcheur à l'étage. */
const MEZZANINE_THRESHOLD = 1.4;

/** Marche montante tolérée entre deux images (escalier, seuils). */
const STEP_UP = 0.65;

/**
 * Crée la visite à pied.
 *
 * `surfaceHeightAt(x, z)` renvoie la surface la plus haute : sans filtre, une dalle d'étage
 * serait retenue comme sol alors qu'on marche dessous. On ne retient donc une surface que si
 * elle est atteignable depuis les pieds, sinon on interroge le niveau courant.
 *
 * @param {object} deps Dépendances fournies par le bootstrap.
 * @param {THREE.PerspectiveCamera} deps.camera Caméra pilotée.
 * @param {HTMLElement} deps.domElement Élément qui reçoit le glisser.
 * @param {Array<object>} deps.colliders Volumes bloquants.
 * @param {(x: number, z: number, level?: string|null) => number|null} deps.surfaceHeightAt Hauteur praticable.
 * @param {{ GROUND: string, MEZZANINE: string }} deps.levels Niveaux de la scène.
 * @param {{ x: number, z: number, yaw?: number }} [deps.start] Point d'apparition.
 * @param {number} [deps.eyeHeight=1.65] Hauteur des yeux au-dessus du sol.
 * @returns {object} Commandes de la visite.
 */
export function createWalkMode({
  camera,
  domElement,
  colliders,
  surfaceHeightAt,
  levels,
  start = { x: 0, z: 5.4 },
  eyeHeight = 1.65,
}) {
  let ground = 0;

  function surfaceForWalker(x, z) {
    if (typeof surfaceHeightAt !== 'function') return null;
    const highest = surfaceHeightAt(x, z, null);
    if (highest === null) return null;
    if (highest - ground <= STEP_UP) return highest;
    const level = ground > MEZZANINE_THRESHOLD ? levels.MEZZANINE : levels.GROUND;
    return surfaceHeightAt(x, z, level);
  }

  const walk = createFirstPerson({ camera, domElement, colliders, surfaceHeightAt: surfaceForWalker, start });
  walk.place(start);

  return {
    isEnabled: () => walk.isEnabled(),
    enable: () => walk.enable(),
    disable: () => walk.disable(),
    goTo: (x, z) => walk.goTo(x, z),
    /** Place le visiteur et oriente son regard (ex. retour après s'être levé). */
    place: (view) => walk.place(view),
    /** Position courante (repère du restaurant). */
    position: () => ({ x: walk.state.x, z: walk.state.z, yaw: walk.state.yaw, pitch: walk.state.pitch }),
    /**
     * Regarde un point depuis une position donnée (captures, retour au point de vue).
     * @param {number[]} pos Position [x, y, z] (y ignoré : hauteur d'yeux).
     * @param {number[]} target Point visé [x, y, z].
     * @returns {void}
     */
    lookFrom(pos, target) {
      const [x, , z] = pos;
      const dx = target[0] - x;
      const dz = target[2] - z;
      const pitch = Math.atan2(target[1] - eyeHeight, Math.hypot(dx, dz));
      walk.place({ x, z, yaw: Math.atan2(-dx, -dz), pitch });
    },
    update: (dt) => {
      walk.update(dt);
      ground = Math.max(0, camera.position.y - eyeHeight);
    },
    groundY: () => ground,
    dispose: () => walk.dispose(),
  };
}
