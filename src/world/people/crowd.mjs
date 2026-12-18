/**
 * @file    src/world/people/crowd.mjs
 * @brief   Orchestrateur de la foule : tablées liées au statut des tables, personnel, visiteurs, accueil.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Point d'entrée unique de la vie du restaurant. Une table passe « occupée » (réseau,
 *          admin, autre onglet) → des convives s'y assoient et le service s'y dirige.
 */

import * as THREE from 'three';

import { TABLE_STATUS } from '../../config/constants.mjs';
import { seatParty } from './diners.mjs';
import { createNavGrid } from './nav-grid.mjs';
import { buildObstacles } from './nav-obstacles.mjs';
import { headingOf } from './path-follower.mjs';
import { createStaff } from './staff.mjs';
import { dressTable } from './table-life.mjs';
import { createVisitors } from './visitors.mjs';

/** Emprise de la grille : salle, terrasse et portillon (la rue est parcourue en ligne droite). */
export const NAV_BOUNDS = Object.freeze({ minX: -11, maxX: 11, minZ: -7, maxZ: 17.4 });

const GREETINGS = Object.freeze({
  doorman: [
    '¡Bienvenidos a El Nacional! Entrez, je vous en prie.',
    'Bonsoir ! La salle est pleine de vie ce soir.',
  ],
  host: [
    'Bonsoir ! Choisissez votre table sur le plan, je m’occupe du reste.',
    'Une table pour combien ? La terrasse est très agréable.',
  ],
});

/**
 * Crée la foule.
 * @param {{ tablesGroup: THREE.Group, onGreet?: (who: 'doorman'|'host', text: string) => void,
 *   density?: number }} options Tables du restaurant, rappel de salutation, densité (0..1).
 * @returns {{ object3D: THREE.Group, setTableStatus: (id: string, status: string) => void,
 *   update: (dt: number, time: number, viewer?: THREE.Vector3|null) => void,
 *   stats: () => { diners: number, staff: number, visitors: number } }} Foule.
 */
export function createCrowd({ tablesGroup, onGreet = () => {}, density = 0.85 }) {
  const object3D = new THREE.Group();
  object3D.name = 'crowd';
  const grid = createNavGrid({ ...NAV_BOUNDS, obstacles: buildObstacles() });
  const parties = new Map();
  const dressings = new Map();
  const tableById = (id) => tablesGroup.children.find((c) => c.userData?.id === id);

  function syncTable(table) {
    const { id, status } = table.userData;
    parties.get(id)?.dispose();
    parties.delete(id);
    dressings.get(id)?.();
    let seatedChairs = [];
    if (status === TABLE_STATUS.OCCUPIED) {
      const party = seatParty(table, { fill: density });
      parties.set(id, party);
      seatedChairs = party.diners.map((d) => d.person.root.parent);
    }
    dressings.set(id, dressTable(table, status, seatedChairs));
  }
  tablesGroup.children.forEach(syncTable);

  const staff = createStaff({
    grid,
    group: object3D,
    getOccupiedTables: () =>
      tablesGroup.children.map((c) => c.userData).filter((d) => d.status === TABLE_STATUS.OCCUPIED),
  });
  const visitors = createVisitors({
    grid,
    group: object3D,
    onArrive: () => staff.doorman.do({ wait: 2.2, gesture: 'wave' }),
  });

  const cooldown = { doorman: 0, host: 0 };
  const lines = { doorman: 0, host: 0 };

  /** Le portier et l'hôtesse se tournent vers l'utilisateur et lui parlent quand il approche. */
  function greet(who, agent, bubble, viewer, radius, dt) {
    cooldown[who] = Math.max(0, cooldown[who] - dt);
    const dx = viewer.x - agent.walker.x;
    const dz = viewer.z - agent.walker.z;
    const near = Math.hypot(dx, dz) < radius && viewer.y < 3;
    agent.lookHeading = near ? headingOf(dx, dz) : 0; // au repos : tous deux font face à l'entrée
    if (near && cooldown[who] === 0) {
      const text = GREETINGS[who][lines[who] % GREETINGS[who].length];
      lines[who] += 1;
      bubble.say(text, 5);
      if (who === 'doorman') agent.do({ wait: 1.8, gesture: 'wave' });
      onGreet(who, text);
      cooldown[who] = 40;
    }
  }

  return {
    object3D,
    grid,

    setTableStatus(id, status) {
      const table = tableById(id);
      if (table && table.userData.status === status) syncTable(table);
    },

    /**
     * Réponse à un signe de la main de l'utilisateur (body-tracking / mains) : le membre du
     * personnel d'accueil le plus proche lui rend son salut.
     * @param {{ x: number, z: number }} viewer Position de l'utilisateur (repère restaurant).
     * @returns {'doorman'|'host'|null} Qui a répondu, `null` si personne n'est à portée.
     */
    respondToWave(viewer) {
      const reach = (agent) => Math.hypot(viewer.x - agent.walker.x, viewer.z - agent.walker.z);
      const who = reach(staff.doorman) <= reach(staff.host) ? 'doorman' : 'host';
      const agent = who === 'doorman' ? staff.doorman : staff.host;
      if (reach(agent) > 9) return null;
      agent.lookHeading = headingOf(viewer.x - agent.walker.x, viewer.z - agent.walker.z);
      agent.do({ wait: 1.6, gesture: 'wave' });
      (who === 'doorman' ? staff.doormanBubble : staff.hostBubble).say('¡Hola! Un plaisir de vous voir.', 4);
      return who;
    },

    update(dt, time, viewer = null) {
      parties.forEach((party) => party.update(dt, time));
      staff.update(dt, time);
      visitors.update(dt, time);
      if (viewer) {
        greet('doorman', staff.doorman, staff.doormanBubble, viewer, 3.4, dt);
        greet('host', staff.host, staff.hostBubble, viewer, 2.6, dt);
      }
    },

    /** Personnel et visiteurs en mouvement : les portes s'ouvrent devant eux. */
    walkers: () => [...staff.agents.map((agent) => agent.walker), ...visitors.walkers()],

    stats() {
      let diners = 0;
      parties.forEach((p) => (diners += p.diners.length));
      return { diners, staff: staff.agents.length, visitors: visitors.count() };
    },
  };
}
