/**
 * @file    src/interaction/doors.mjs
 * @brief   Portes vivantes : ouverture à l'approche (client, personnel, passants), clic, va-et-vient.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Anime chaque pivot `userData.door` par un ressort amorti, allume la pièce arrière à
 *          mesure que la porte s'ouvre et signale ouverture / fermeture au son.
 */

import { createRng } from '../world/people/rng.mjs';

/** Rayon (m) dans lequel un membre du personnel ou un passant ouvre une porte. */
const WALKER_REACH = { entrance: 1.15, kitchen: 0.95, wc: 0 };
/** Passages simulés : un commis sort de la cuisine, un client des toilettes. */
const SERVICE_RHYTHM = { kitchen: [16, 30, 2.4], wc: [45, 80, 3.2] };

/**
 * Pas d'un ressort amorti (Euler semi-implicite).
 * @param {{ angle: number, vel: number }} d État angulaire.
 * @param {number} target Angle visé.
 * @param {number} stiffness Raideur.
 * @param {number} damping Amortissement.
 * @param {number} dt Pas de temps.
 * @returns {void}
 */
export function springStep(d, target, stiffness, damping, dt) {
  d.vel += (-stiffness * (d.angle - target) - damping * d.vel) * dt;
  d.angle += d.vel * dt;
}

/**
 * Crée le contrôleur des portes trouvées sous `root`.
 * @param {{ root: import('three').Object3D, onEvent?: (type: 'open'|'close', door: object) => void,
 *   seed?: number }} options Racine du décor et rappel sonore.
 * @returns {{ update: (dt: number, viewer: {x:number,y:number,z:number}, walkers?: Array<{x:number,z:number}>) => void,
 *   toggle: (pivot: import('three').Object3D) => void, meshes: import('three').Object3D[],
 *   openness: (kind: string) => number }} Contrôleur.
 */
export function createDoorController({ root, onEvent = () => {}, seed = 7 }) {
  const rng = createRng(seed);
  const doors = [];
  const meshes = [];
  const spills = [];
  root.traverse((node) => {
    if (node.userData?.door) {
      const spec = node.userData.door;
      doors.push({ pivot: node, spec, kind: spec.id.split('-')[0], angle: 0, vel: 0, open: false });
    }
    if (node.isMesh && node.userData?.doorPivot) meshes.push(node);
    if (node.isLight && node.userData?.spillFor) spills.push(node);
  });

  const hold = { entrance: 0, kitchen: 0, wc: 0 };
  const timer = { kitchen: 8 + rng() * 10, wc: 30 + rng() * 30 };
  const state = new Map(); // kind → ouvert ?

  const near = (a, b, r) => r > 0 && Math.hypot(a.x - b.x, a.z - b.z) < r;

  function wants(kind, spec, viewer, walkers) {
    if (hold[kind] > 0) return true;
    if (viewer && viewer.y < 3 && near(viewer, spec, spec.reach)) return true;
    return walkers.some((w) => near(w, spec, WALKER_REACH[kind] ?? 0));
  }

  function openness(kind) {
    const list = doors.filter((d) => d.kind === kind);
    if (!list.length) return 0;
    return Math.max(...list.map((d) => Math.min(1, Math.abs(d.angle / d.spec.openAngle))));
  }

  return {
    meshes,
    openness,

    /** Clic sur un vantail : ouvre (6 s) ou referme toute la porte. */
    toggle(pivot) {
      const door = doors.find((d) => d.pivot === pivot);
      if (!door) return;
      hold[door.kind] = state.get(door.kind) ? 0 : 6;
      if (!hold[door.kind]) state.set(`${door.kind}:forceClose`, 1.2);
    },

    update(dt, viewer, walkers = []) {
      const step = Math.min(dt, 0.05);
      Object.keys(timer).forEach((kind) => {
        timer[kind] -= step;
        if (timer[kind] <= 0) {
          const [min, max, length] = SERVICE_RHYTHM[kind];
          hold[kind] = Math.max(hold[kind], length);
          timer[kind] = min + rng() * (max - min);
        }
      });
      Object.keys(hold).forEach((kind) => (hold[kind] = Math.max(0, hold[kind] - step)));

      const decided = new Map();
      for (const d of doors) {
        if (!decided.has(d.kind)) {
          const forced = (state.get(`${d.kind}:forceClose`) ?? 0) - step;
          state.set(`${d.kind}:forceClose`, Math.max(0, forced));
          const open = forced <= 0 && wants(d.kind, d.spec, viewer, walkers);
          if (open !== Boolean(state.get(d.kind))) onEvent(open ? 'open' : 'close', d);
          state.set(d.kind, open);
          decided.set(d.kind, open);
        }
        const target = decided.get(d.kind) ? d.spec.openAngle : 0;
        // Va-et-vient : ressort peu amorti, la porte bat deux ou trois fois avant de s'arrêter.
        if (d.spec.swing && target === 0) springStep(d, 0, 26, 1.9, step);
        else springStep(d, target, target === 0 ? 14 : 22, target === 0 ? 7.5 : 8.5, step);
        d.pivot.rotation.y = d.angle;
      }
      spills.forEach((light) => (light.intensity = 3.5 * openness(light.userData.spillFor)));
    },
  };
}
