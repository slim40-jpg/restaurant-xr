/**
 * @file    src/world/people/staff.mjs
 * @brief   Personnel du restaurant : serveurs, barmen, hôtesse, portier, écailler, trancheur, chef.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Donne un métier à chaque personnage : les serveurs font de vrais allers-retours
 *          cuisine → table occupée (A*), le portier et l'hôtesse accueillent l'utilisateur.
 */

import { createAgent } from './agent.mjs';
import { generateAppearance } from './appearance.mjs';
import { SERVICE_POINTS, tableFootprint } from './nav-obstacles.mjs';
import { headingOf } from './path-follower.mjs';
import { createPerson } from './person.mjs';
import { createRng, range } from './rng.mjs';
import { createSpeechBubble } from './speech-bubble.mjs';

/** Postes fixes : position, cap, geste de travail. */
const POSTS = Object.freeze([
  { role: 'bartender', x: 0, z: -1.68, facing: Math.PI, gestures: ['wipe', 'shake', null] },
  { role: 'bartender', x: 6, z: -1.68, facing: Math.PI, gestures: ['wipe', null, 'shake'] },
  { role: 'chef', x: 5.2, z: -6.25, facing: 0, gestures: ['talk', null] },
  { role: 'bartender', x: -1.8, z: 5.62, facing: Math.PI, gestures: ['shuck'], name: 'ostrero' },
  { role: 'chef', x: -4.6, z: 5.05, facing: Math.PI, gestures: ['slice'], name: 'carver' },
]);

/**
 * Points de service atteignables autour d'une table, calculés une fois (obstacles statiques).
 * @param {object} grid Grille de navigation.
 * @param {object} table Données de table (`userData`).
 * @returns {Array<{ x: number, z: number, facing: number }>} Points où un serveur peut se tenir.
 */
export function serviceSpots(grid, table) {
  const fp = tableFootprint(table);
  const reach = fp.type === 'disc' ? fp.r + 0.3 : Math.max(fp.maxX - fp.minX, fp.maxZ - fp.minZ) / 2 + 0.3;
  const spots = [];
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    const x = table.x + Math.cos(a) * reach;
    const z = table.z + Math.sin(a) * reach;
    if (!grid.isFree(x, z)) continue;
    const path = grid.findPath(SERVICE_POINTS.kitchenPass, { x, z });
    if (path && Math.hypot(path.at(-1).x - x, path.at(-1).z - z) < 0.05) {
      spots.push({ x, z, facing: headingOf(table.x - x, table.z - z) });
    }
  }
  return spots;
}

/**
 * Crée le personnel et l'ajoute au groupe.
 * @param {{ grid: object, group: import('three').Object3D, getOccupiedTables: () => object[],
 *   seed?: number }} options Grille, groupe parent, tables occupées (vivant), graine.
 * @returns {{ agents: object[], host: object, doorman: object, hostBubble: object,
 *   doormanBubble: object, update: (dt: number, time: number) => void }} Personnel.
 */
export function createStaff({ grid, group, getOccupiedTables, seed = 7 }) {
  const rng = createRng(seed);
  const spotCache = new Map();
  const agents = [];

  const spawn = (role, x, z, facing, i) => {
    const person = createPerson(generateAppearance(seed * 101 + i * 13, role));
    group.add(person.root);
    const agent = createAgent(person, { grid, x, z, heading: facing, timeOffset: i * 3.7 });
    agent.lookHeading = facing;
    agents.push(agent);
    return agent;
  };

  // Serveurs : boucle cuisine → table occupée → cuisine.
  const serve = (agent) => {
    const pass = SERVICE_POINTS.kitchenPass;
    const tables = getOccupiedTables();
    if (tables.length === 0) {
      agent.do({ walk: pass }, { wait: 4, gesture: 'wipe', facing: pass.facing }, { call: serve });
      return;
    }
    const table = tables[Math.floor(rng() * tables.length)];
    if (!spotCache.has(table.id)) spotCache.set(table.id, serviceSpots(grid, table));
    const spots = spotCache.get(table.id);
    if (spots.length === 0) {
      agent.do({ wait: 1 }, { call: serve });
      return;
    }
    const spot = spots[Math.floor(rng() * spots.length)];
    agent.do(
      { walk: pass },
      { wait: range(rng, 1.5, 3.5), facing: pass.facing },
      { call: (a) => (a.carrying = true) },
      { walk: spot },
      { wait: 0.6, facing: spot.facing },
      { call: (a) => (a.carrying = false) },
      { wait: range(rng, 1.8, 3), gesture: 'serve', facing: spot.facing },
      { wait: range(rng, 0.5, 2), gesture: 'talk', facing: spot.facing },
      { call: serve }
    );
  };

  // Départs répartis dans l'allée libre devant la cuisine (aucun dans l'emprise d'une table).
  const starts = [
    [4.6, -5.6],
    [5.5, -5.0],
    [6.0, -4.2],
    [4.9, -4.6],
  ];
  for (let i = 0; i < starts.length; i += 1) {
    const a = spawn('waiter', starts[i][0], starts[i][1], 0, i);
    a.walker.speed = range(rng, 1.05, 1.3);
    a.do({ wait: i * 2.5 }, { call: serve });
  }

  const posted = POSTS.map((post, i) => {
    const agent = spawn(post.role, post.x, post.z, post.facing, 10 + i);
    agent.idleGesture = post.gestures[0];
    return { agent, post, timer: range(rng, 3, 8), index: 0 };
  });

  const host = spawn(
    'host',
    SERVICE_POINTS.hostDesk.x,
    SERVICE_POINTS.hostDesk.z,
    SERVICE_POINTS.hostDesk.facing,
    30
  );
  const doorman = spawn(
    'doorman',
    SERVICE_POINTS.doorman.x,
    SERVICE_POINTS.doorman.z,
    SERVICE_POINTS.doorman.facing,
    31
  );
  const hostBubble = createSpeechBubble(host.person.root);
  const doormanBubble = createSpeechBubble(doorman.person.root, 2.3);

  return {
    agents,
    host,
    doorman,
    hostBubble,
    doormanBubble,
    update(dt, time) {
      posted.forEach((p) => {
        p.timer -= dt;
        if (p.timer <= 0) {
          p.index = (p.index + 1) % p.post.gestures.length;
          p.agent.idleGesture = p.post.gestures[p.index];
          p.timer = range(rng, 4, 9);
        }
      });
      agents.forEach((a) => a.update(dt, time));
      hostBubble.update(dt);
      doormanBubble.update(dt);
    },
  };
}
