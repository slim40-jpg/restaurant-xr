/**
 * @file    src/world/people/nav-grid.mjs
 * @brief   Grille de navigation, recherche A* (8 voisins) et lissage par ligne de vue.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Calcule les trajets du personnel et des clients autour du mobilier, sans Three.js.
 */

import { insideShape } from './nav-obstacles.mjs';

const SQRT2 = Math.SQRT2;
const NEIGHBOURS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, SQRT2],
  [1, -1, SQRT2],
  [-1, 1, SQRT2],
  [-1, -1, SQRT2],
];

/** File de priorité minimale (tas binaire) sur des indices de cellule. */
class MinHeap {
  constructor() {
    this.items = [];
  }
  get size() {
    return this.items.length;
  }
  push(index, priority) {
    const items = this.items;
    items.push([index, priority]);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent][1] <= items[i][1]) break;
      [items[parent], items[i]] = [items[i], items[parent]];
      i = parent;
    }
  }
  pop() {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < items.length && items[l][1] < items[m][1]) m = l;
        if (r < items.length && items[r][1] < items[m][1]) m = r;
        if (m === i) break;
        [items[m], items[i]] = [items[i], items[m]];
        i = m;
      }
    }
    return top[0];
  }
}

/**
 * Construit la grille.
 * @param {{ minX: number, maxX: number, minZ: number, maxZ: number, cell?: number, margin?: number,
 *   obstacles: object[] }} options Emprise, taille de cellule, rayon d'agent et obstacles.
 * @returns {{ cols: number, rows: number, cell: number, minX: number, minZ: number, blocked: Uint8Array,
 *   toCell: Function, toWorld: Function, isFree: Function, nearestFree: Function,
 *   findPath: Function }} Grille prête à interroger.
 */
export function createNavGrid({ minX, maxX, minZ, maxZ, cell = 0.15, margin = 0.2, obstacles }) {
  const cols = Math.ceil((maxX - minX) / cell);
  const rows = Math.ceil((maxZ - minZ) / cell);
  const blocked = new Uint8Array(cols * rows);

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = minX + (c + 0.5) * cell;
      const z = minZ + (r + 0.5) * cell;
      if (obstacles.some((shape) => insideShape(shape, x, z, margin))) blocked[r * cols + c] = 1;
    }
  }

  const toCell = (x, z) => [Math.floor((x - minX) / cell), Math.floor((z - minZ) / cell)];
  const toWorld = (c, r) => ({ x: minX + (c + 0.5) * cell, z: minZ + (r + 0.5) * cell });
  const inBounds = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows;
  const isFreeCell = (c, r) => inBounds(c, r) && blocked[r * cols + c] === 0;
  const isFree = (x, z) => isFreeCell(...toCell(x, z));

  /** Cellule libre la plus proche (recherche en anneaux), pour un départ ou une arrivée bloqués. */
  function nearestFree(x, z, maxRings = 12) {
    const [c0, r0] = toCell(x, z);
    if (isFreeCell(c0, r0)) return [c0, r0];
    for (let ring = 1; ring <= maxRings; ring += 1) {
      let best = null;
      let bestD = Infinity;
      for (let dr = -ring; dr <= ring; dr += 1) {
        for (let dc = -ring; dc <= ring; dc += 1) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring || !isFreeCell(c0 + dc, r0 + dr)) continue;
          const d = dc * dc + dr * dr;
          if (d < bestD) [best, bestD] = [[c0 + dc, r0 + dr], d];
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** Vrai si le segment entre deux points ne traverse aucune cellule bloquée (pas de 1/2 cellule). */
  function lineOfSight(a, b) {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (cell * 0.5));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      if (!isFree(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
    }
    return true;
  }

  /** Supprime les points intermédiaires visibles l'un de l'autre (« string pulling »). */
  function smooth(points) {
    if (points.length <= 2) return points;
    const out = [points[0]];
    let anchor = 0;
    for (let i = 2; i < points.length; i += 1) {
      if (!lineOfSight(points[anchor], points[i])) {
        out.push(points[i - 1]);
        anchor = i - 1;
      }
    }
    out.push(points[points.length - 1]);
    return out;
  }

  /**
   * Trajet le plus court entre deux points du monde.
   * @param {{ x: number, z: number }} from Départ.
   * @param {{ x: number, z: number }} to Arrivée.
   * @returns {Array<{ x: number, z: number }>|null} Points lissés (départ et arrivée exacts), ou `null`.
   */
  function findPath(from, to) {
    const start = nearestFree(from.x, from.z);
    const goal = nearestFree(to.x, to.z);
    if (!start || !goal) return null;
    const startIndex = start[1] * cols + start[0];
    const goalIndex = goal[1] * cols + goal[0];
    const g = new Float32Array(cols * rows).fill(Infinity);
    const came = new Int32Array(cols * rows).fill(-1);
    const closed = new Uint8Array(cols * rows);
    const heuristic = (c, r) => Math.hypot(c - goal[0], r - goal[1]);
    const open = new MinHeap();
    g[startIndex] = 0;
    open.push(startIndex, heuristic(...start));

    while (open.size > 0) {
      const current = open.pop();
      if (current === goalIndex) break;
      if (closed[current]) continue;
      closed[current] = 1;
      const c = current % cols;
      const r = (current - c) / cols;
      for (const [dc, dr, cost] of NEIGHBOURS) {
        const nc = c + dc;
        const nr = r + dr;
        // Pas de coupe d'angle : une diagonale exige les deux cellules orthogonales libres.
        if (!isFreeCell(nc, nr) || (dc && dr && (!isFreeCell(c + dc, r) || !isFreeCell(c, r + dr)))) continue;
        const next = nr * cols + nc;
        const tentative = g[current] + cost;
        if (tentative < g[next]) {
          g[next] = tentative;
          came[next] = current;
          open.push(next, tentative + heuristic(nc, nr));
        }
      }
    }

    if (startIndex !== goalIndex && came[goalIndex] === -1) return null;
    const cells = [];
    for (let i = goalIndex; i !== -1; i = came[i]) cells.push(toWorld(i % cols, Math.floor(i / cols)));
    cells.reverse();
    cells[0] = { x: from.x, z: from.z };
    if (isFree(to.x, to.z)) cells[cells.length - 1] = { x: to.x, z: to.z };
    return smooth(cells);
  }

  return {
    cols,
    rows,
    cell,
    minX,
    minZ,
    blocked,
    toCell,
    toWorld,
    isFree,
    nearestFree,
    findPath,
    lineOfSight,
  };
}
