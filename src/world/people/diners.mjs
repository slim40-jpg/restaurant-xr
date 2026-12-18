/**
 * @file    src/world/people/diners.mjs
 * @brief   Convives assis sur les chaises d'une table occupée, avec une vraie conversation.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Une table occupée = une tablée vivante : un orateur à la fois, les autres le regardent,
 *          mangent, boivent, rient ; de temps en temps toute la table trinque.
 */

import { generateAppearance } from './appearance.mjs';
import { createPerson } from './person.mjs';
import { addGesture } from './gestures.mjs';
import { addIdle, applyTarget, basePose, emptyTarget, resetTarget } from './poses.mjs';
import { createRng, hashString, range } from './rng.mjs';
import { wrapAngle } from './path-follower.mjs';

/** Durée (s) d'un geste avant d'en tirer un autre. */
const ACTION_TIME = { eat: [3, 7], drink: [2.2, 3.2], listen: [2, 5], talk: [2, 5], laugh: [1.2, 2] };

/**
 * Chaises d'une table, dans l'ordre de création (furniture.mjs les marque `isChair`).
 * @param {import('three').Object3D} table Groupe de table.
 * @returns {import('three').Object3D[]} Chaises.
 */
export function chairsOf(table) {
  return table.children.filter((child) => child.userData?.isChair);
}

/**
 * Angle de tête (local au convive) pour regarder un autre convive de la même table.
 * @param {{ x: number, z: number, facing: number }} from Convive qui regarde.
 * @param {{ x: number, z: number }} to Convive regardé.
 * @returns {number} Rotation Y de la tête, bornée à ±1,2 rad (au-delà, on tournerait le buste).
 */
export function headYawToward(from, to) {
  const yaw = wrapAngle(Math.atan2(to.x - from.x, to.z - from.z) - from.facing);
  return Math.max(-1.2, Math.min(1.2, yaw));
}

/**
 * Installe une tablée.
 * @param {import('three').Object3D} table Groupe de table (`userData.id`, `capacity`).
 * @param {{ seed?: number, fill?: number }} [options] Graine et taux de remplissage.
 * @returns {{ id: string, diners: object[], update: (dt: number, time: number) => void,
 *   dispose: () => void }} Tablée.
 */
export function seatParty(table, { seed = hashString(table.userData.id), fill = 0.85 } = {}) {
  const rng = createRng(seed);
  const chairs = chairsOf(table);
  const keep = Math.max(Math.min(2, chairs.length), Math.round(chairs.length * (fill + rng() * (1 - fill))));
  const diners = chairs.slice(0, keep).map((chair, i) => {
    const person = createPerson(generateAppearance(hashString(`${table.userData.id}#${i}#${seed}`)));
    person.root.position.set(0, 0, 0.03);
    chair.add(person.root);
    return {
      person,
      seat: { x: chair.position.x, z: chair.position.z, facing: chair.rotation.y },
      target: emptyTarget(),
      action: 'listen',
      timer: range(rng, 0, 3),
      offset: range(rng, 0, 100),
    };
  });

  let speaker = 0;
  let speakerTimer = 3;
  let toastTimer = range(rng, 25, 70);
  let toasting = 0;

  const chooseAction = (diner, index) => {
    const roll = rng();
    if (index === speaker) diner.action = roll < 0.75 ? 'talk' : 'drink';
    else if (roll < 0.45) diner.action = 'eat';
    else if (roll < 0.58) diner.action = 'drink';
    else diner.action = 'listen';
    const [lo, hi] = ACTION_TIME[diner.action];
    diner.timer = range(rng, lo, hi);
  };

  return {
    id: table.userData.id,
    diners,

    update(dt, time) {
      speakerTimer -= dt;
      if (speakerTimer <= 0 && diners.length > 1) {
        speaker = (speaker + 1 + Math.floor(rng() * (diners.length - 1))) % diners.length;
        speakerTimer = range(rng, 3, 7);
        // Un trait d'esprit sur cinq fait rire la table.
        if (rng() < 0.2)
          diners.forEach((d, i) => i !== speaker && ((d.action = 'laugh'), (d.timer = range(rng, 1.2, 2))));
      }
      toastTimer -= dt;
      if (toastTimer <= 0) {
        toasting = 3.2;
        toastTimer = range(rng, 60, 120);
      }
      toasting = Math.max(0, toasting - dt);

      diners.forEach((diner, i) => {
        diner.timer -= dt;
        if (diner.timer <= 0) chooseAction(diner, i);
        const t = resetTarget(diner.target);
        const local = time * diner.person.look.tempo + diner.offset;
        basePose('sit', t);
        addIdle(t, local);
        if (toasting > 0) addGesture(t, 'toast', local);
        else addGesture(t, diner.action, local);
        if (i !== speaker && diners[speaker]) t.head.y = headYawToward(diner.seat, diners[speaker].seat);
        diner.person.props.fork.visible = diner.action === 'eat' && toasting === 0;
        diner.person.props.glass.visible = toasting > 0 || diner.action === 'drink';
        applyTarget(diner.person, t, dt, 6);
      });
    },

    dispose() {
      diners.forEach(({ person }) => person.root.removeFromParent());
    },
  };
}
