/**
 * @file    src/world/people/visitors.mjs
 * @brief   Vie autour de la salle : passants dans la rue, clients qui arrivent, prennent un verre, repartent.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Le lieu n'est jamais figé : un groupe franchit le portillon, salue le portier,
 *          passe à l'accueil, s'installe au bar à huîtres, puis s'en va.
 */

import { createAgent } from './agent.mjs';
import { generateAppearance } from './appearance.mjs';
import { SERVICE_POINTS } from './nav-obstacles.mjs';
import { createPerson } from './person.mjs';
import { createRng, range } from './rng.mjs';

/** Places debout au bar à huîtres (côté salle), face au comptoir. */
export const STANDING_SLOTS = Object.freeze([
  { x: -3.0, z: 4.08 },
  { x: -2.35, z: 4.02 },
  { x: -1.4, z: 4.05 },
  { x: -0.7, z: 4.1 },
]);

const STREET_Z = [18.9, 19.7];
const STREET_X = 26;

/**
 * Crée les visiteurs.
 * @param {{ grid: object, group: import('three').Object3D, seed?: number,
 *   onArrive?: (agent: object) => void }} options Grille, groupe parent, graine, rappel d'arrivée au portier.
 * @returns {{ update: (dt: number, time: number) => void, count: () => number }} Visiteurs.
 */
export function createVisitors({ grid, group, seed = 99, onArrive = () => {} }) {
  const rng = createRng(seed);
  const active = new Set();
  const occupiedSlots = new Map();
  let nextArrival = 6;
  let serial = 0;

  const spawn = (x, z, heading) => {
    serial += 1;
    const person = createPerson(generateAppearance(seed * 7919 + serial * 31));
    group.add(person.root);
    const agent = createAgent(person, {
      grid,
      x,
      z,
      heading,
      speed: range(rng, 0.95, 1.25),
      timeOffset: serial,
    });
    active.add(agent);
    return agent;
  };

  const despawn = (agent) => {
    agent.person.root.removeFromParent();
    active.delete(agent);
    for (const [slot, owner] of occupiedSlots) if (owner === agent) occupiedSlots.delete(slot);
  };

  // Passants : traversent la rue en ligne droite, sans fin.
  for (let i = 0; i < 4; i += 1) {
    const dir = i % 2 === 0 ? 1 : -1;
    const z = STREET_Z[i % 2];
    const walker = spawn(-dir * STREET_X + range(rng, -10, 10), z, dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    const loop = (a) =>
      a.do(
        { walk: { x: dir * STREET_X, z }, direct: true },
        { call: (b) => b.teleport(-dir * STREET_X, z) },
        { call: loop }
      );
    loop(walker);
  }

  const leave = (agent) =>
    agent.do(
      { walk: SERVICE_POINTS.doorInside },
      { walk: SERVICE_POINTS.doorOutside },
      { walk: SERVICE_POINTS.gardenGate },
      { walk: SERVICE_POINTS.street, direct: true },
      { walk: { x: STREET_X, z: STREET_Z[1] }, direct: true },
      { call: despawn }
    );

  const arrive = () => {
    const free = STANDING_SLOTS.filter((s) => !occupiedSlots.has(s));
    if (free.length < 2) return;
    const party = [0, 1].map((k) => spawn(-STREET_X - k * 0.9, STREET_Z[0], Math.PI / 2));
    party.forEach((agent, k) => {
      const slot = free[k];
      occupiedSlots.set(slot, agent);
      const partner = free[1 - k];
      agent.do(
        { wait: k * 0.9 },
        { walk: SERVICE_POINTS.street, direct: true },
        { walk: SERVICE_POINTS.gardenGate, direct: true },
        { walk: SERVICE_POINTS.doorOutside },
        { call: () => k === 0 && onArrive(agent) },
        { walk: SERVICE_POINTS.doorInside },
        { walk: SERVICE_POINTS.hostFront },
        { wait: 2.5, gesture: k === 0 ? 'talk' : null, facing: Math.PI },
        { walk: slot },
        { wait: 0.5, facing: Math.PI },
        {
          call: (a) => {
            // Face au comptoir, légèrement tourné vers l'autre convive : on se parle en buvant.
            a.lookHeading = Math.PI + (partner.x > slot.x ? -0.6 : 0.6);
            a.idleGesture = 'drink';
          },
        },
        { wait: range(rng, 6, 10), gesture: 'talk' },
        { wait: range(rng, 4, 8), gesture: 'drink' },
        { wait: range(rng, 6, 12), gesture: k === 0 ? 'laugh' : 'talk' },
        { wait: range(rng, 10, 20), gesture: 'talk' },
        {
          call: (a) => {
            a.idleGesture = null;
            a.lookHeading = null;
          },
        },
        { call: leave }
      );
    });
  };

  return {
    count: () => active.size,
    /** Positions des visiteurs en marche (ouverture des portes). */
    walkers: () => Array.from(active, (agent) => agent.walker),
    update(dt, time) {
      nextArrival -= dt;
      if (nextArrival <= 0) {
        arrive();
        nextArrival = range(rng, 22, 38);
      }
      active.forEach((agent) => {
        agent.update(dt, time);
        agent.person.props.glass.visible = agent.idleGesture === 'drink';
      });
    },
  };
}
