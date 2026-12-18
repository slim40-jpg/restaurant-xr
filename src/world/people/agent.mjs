/**
 * @file    src/world/people/agent.mjs
 * @brief   Personnage mobile piloté par une file de tâches : marcher, attendre, gesticuler, rappeler.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Comportement commun au personnel et aux visiteurs ; les rôles ne font qu'empiler des tâches.
 */

import { addGesture } from './gestures.mjs';
import { addIdle, addTray, addWalk, applyTarget, basePose, emptyTarget, resetTarget } from './poses.mjs';
import { groundHeight, stepWalker, turnToward } from './path-follower.mjs';

/** Foulée double : 1,3 m pour un cycle complet de 2π. */
const STRIDE = 1.3;

/**
 * Crée un agent autour d'un personnage déjà construit.
 * @param {ReturnType<import('./person.mjs').createPerson>} person Personnage.
 * @param {{ grid: object, x: number, z: number, heading?: number, speed?: number,
 *   timeOffset?: number }} options Grille de navigation et position initiale.
 * @returns {object} Agent : `do(...)`, `update(dt, time)`, `busy`, `walker`.
 */
export function createAgent(person, { grid, x, z, heading = 0, speed = 1.1, timeOffset = 0 }) {
  const walker = { x, z, heading, path: [], index: 0, speed, turnRate: 5 };
  const target = emptyTarget();
  const queue = [];
  let current = null;
  let phase = 0;
  let walkAmount = 0;
  let elapsed = 0;

  const agent = {
    person,
    walker,
    carrying: false,
    /** Geste permanent (barman qui essuie, portier qui salue…), écrasé par celui d'une tâche. */
    idleGesture: null,
    /** Cap imposé à l'arrêt (ex. : faire face au client). `null` = garder le cap. */
    lookHeading: null,
    get busy() {
      return current !== null || queue.length > 0;
    },

    /**
     * Ajoute des tâches : `{ walk: {x,z}, direct? }`, `{ wait: s, gesture?, facing? }`, `{ call: fn }`.
     * @param {...object} tasks Tâches, exécutées dans l'ordre.
     * @returns {object} L'agent (chaînage).
     */
    do(...tasks) {
      queue.push(...tasks);
      return agent;
    },

    /** Vide la file (ex. : un visiteur qui repart). */
    clear() {
      queue.length = 0;
      current = null;
      walker.path = [];
    },

    teleport(px, pz, h = walker.heading) {
      walker.x = px;
      walker.z = pz;
      walker.heading = h;
    },

    update(dt, time) {
      const local = time * person.look.tempo + timeOffset;
      let moving = false;
      let gesture = agent.idleGesture;

      if (!current && queue.length) {
        current = queue.shift();
        elapsed = 0;
        if (current.walk) {
          // direct : ligne droite (la rue est hors de la grille), sinon trajet A*.
          walker.path = current.direct
            ? [current.walk]
            : (grid.findPath(walker, current.walk) ?? [current.walk]);
          walker.index = 0;
        }
      }

      if (current) {
        elapsed += dt;
        if (current.walk) {
          const { moved, arrived } = stepWalker(walker, dt);
          moving = moved > 0;
          phase += (moved / STRIDE) * Math.PI * 2;
          if (arrived) current = null;
        } else if (current.wait !== undefined) {
          if (current.gesture) gesture = current.gesture;
          if (current.facing !== undefined)
            walker.heading = turnToward(walker.heading, current.facing, 4 * dt);
          if (elapsed >= current.wait) current = null;
        } else if (current.call) {
          current.call(agent);
          current = null;
        }
      } else if (agent.lookHeading !== null) {
        walker.heading = turnToward(walker.heading, agent.lookHeading, 3 * dt);
      }

      walkAmount += ((moving ? 1 : 0) - walkAmount) * Math.min(1, dt * 6);
      resetTarget(target);
      basePose('stand', target);
      addIdle(target, local);
      if (agent.carrying) addTray(target);
      addWalk(target, phase, walkAmount, agent.carrying);
      if (gesture && walkAmount < 0.3) addGesture(target, gesture, local, 1 - walkAmount);
      applyTarget(person, target, dt);

      const root = person.root;
      root.position.set(walker.x, groundHeight(walker.x, walker.z), walker.z);
      root.rotation.y = walker.heading;
      person.props.tray.visible = agent.carrying;
    },
  };
  return agent;
}
