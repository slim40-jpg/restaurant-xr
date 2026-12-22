/**
 * @file    scripts/check-layout.mjs
 * @brief   Contrôle du plan de salle : chaque plateau, chaque chaise et chaque meuble fixe tient dans
 *          la nef, hors des murs, des parois courbes, des colonnes, de la banquette et des îlots.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-11-17
 * @role    Lancé par `npm run verify` et la CI : un plan qui fait entrer une chaise dans un mur
 *          ou deux tables l'une dans l'autre échoue ici, avant tout rendu.
 */

import process from 'node:process';

import { ZONES } from '../src/config/constants.mjs';
import {
  BANQUETTE,
  COLUMNS,
  CORNER_CLEAR,
  DOOR_CLEARANCES,
  INNER_FACE,
  ROOM_CORNERS,
  fixtureShapes,
} from '../src/world/floor-plan.mjs';
import { LEVELS, ROOM_ANCHORS, ROOM_LAYOUT, TABLE_CATALOGUE } from '../src/world/layout.mjs';
import { isBenchTable, tableShapes } from '../src/world/seat-layout.mjs';
import { WALK_COLLIDERS, surfaceHeightAt } from '../src/world/walkable.mjs';

/** Jeu minimal entre une chaise et un mur, une colonne ou un meuble fixe. */
const WALL_MARGIN = 0.05;
const FIXTURE_MARGIN = 0.1;
/** Dos à dos entre deux tables voisines : on doit pouvoir reculer sa chaise. */
const TABLE_GAP = 0.3;

const failures = [];
const report = (ok, label, detail = '') => {
  if (!ok) failures.push(label);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  [${detail}]` : ''}`);
};

const box = (minX, maxX, minZ, maxZ, id) => ({ type: 'box', minX, maxX, minZ, maxZ, id });
const boundsOf = (s) =>
  s.type === 'box' ? s : { minX: s.x - s.r, maxX: s.x + s.r, minZ: s.z - s.r, maxZ: s.z + s.r };

/** Distance d'un point à une boîte (négative à l'intérieur). */
function pointToBox(x, z, b) {
  const dx = Math.max(b.minX - x, 0, x - b.maxX);
  const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
  if (dx > 0 || dz > 0) return Math.hypot(dx, dz);
  return -Math.min(x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z);
}

/** Jeu entre deux formes 2D (négatif = chevauchement). */
function gap(a, b) {
  if (a.type === 'disc' && b.type === 'disc') return Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;
  if (a.type === 'disc') return pointToBox(a.x, a.z, b) - a.r;
  if (b.type === 'disc') return pointToBox(b.x, b.z, a) - b.r;
  const dx = Math.max(a.minX - b.maxX, b.minX - a.maxX);
  const dz = Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ);
  return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
}

/** Jeu entre une forme et l'enveloppe de la nef : murs droits, parois courbes, colonnes. */
function envelopeGap(shape) {
  const b = boundsOf(shape);
  const walls = Math.min(
    INNER_FACE.x - Math.max(Math.abs(b.minX), Math.abs(b.maxX)),
    INNER_FACE.z - Math.max(Math.abs(b.minZ), Math.abs(b.maxZ))
  );
  const corners = Math.min(
    ...ROOM_CORNERS.map((c) =>
      shape.type === 'disc'
        ? Math.hypot(shape.x - c.x, shape.z - c.z) - shape.r - CORNER_CLEAR
        : pointToBox(c.x, c.z, shape) - CORNER_CLEAR
    )
  );
  const columns = Math.min(...COLUMNS.map((c) => gap(shape, { type: 'disc', ...c })));
  const worst = Math.min(walls, corners, columns);
  const what = worst === walls ? 'mur' : worst === corners ? 'paroi courbe' : 'colonne';
  return { value: worst, what };
}

/** Pire valeur d'une liste de mesures `{ value, detail }`. */
const worstOf = (items) => items.reduce((w, it) => (it.value < w.value ? it : w), { value: Infinity });
const fmt = (w) => `${w.value.toFixed(2)} m, ${w.detail}`;

// --- 1. Catalogue ---------------------------------------------------------------
report(TABLE_CATALOGUE.length === 20, 'nombre de tables', `${TABLE_CATALOGUE.length}`);
const ids = new Set(TABLE_CATALOGUE.map((t) => t.id));
report(ids.size === TABLE_CATALOGUE.length, 'identifiants uniques', `${ids.size}`);
report(
  TABLE_CATALOGUE.every((t) => /^T\d{2}$/.test(t.id)),
  'format des identifiants T01..T20'
);

const ground = TABLE_CATALOGUE.filter((t) => t.level === LEVELS.GROUND);
const terrace = TABLE_CATALOGUE.filter((t) => t.level === LEVELS.TERRACE);

// --- 2. Tables de la nef : murs, parois courbes, colonnes ------------------------
const envelope = worstOf(
  ground.flatMap((t) =>
    tableShapes(t).map((s) => {
      const e = envelopeGap(s);
      return { value: e.value, detail: `${t.id} / ${e.what}` };
    })
  )
);
report(envelope.value >= WALL_MARGIN, 'chaises hors des murs, parois courbes et colonnes', fmt(envelope));

// --- 3. Tables de la nef : mobilier fixe et portes de service --------------------
const fixtures = [
  ...WALK_COLLIDERS.filter((c) => c.kind === 'furniture').map((c) =>
    box(
      c.minX,
      c.maxX,
      c.minZ,
      c.maxZ,
      c.maxX > 9 ? 'comptoir du bar' : c.minZ < -6 ? 'banquette' : 'accueil'
    )
  ),
  ...fixtureShapes(),
  ...DOOR_CLEARANCES.map((d) => box(d.minX, d.maxX, d.minZ, d.maxZ, `porte ${d.id}`)),
];
const furniture = worstOf(
  ground.flatMap((t) =>
    tableShapes(t).flatMap((s) => fixtures.map((f) => ({ value: gap(s, f), detail: `${t.id} / ${f.id}` })))
  )
);
report(furniture.value >= FIXTURE_MARGIN, 'tables dégagées du mobilier fixe et des portes', fmt(furniture));

// --- 4. Écart entre tables voisines, par niveau ------------------------------------
for (const [level, tables] of [
  [LEVELS.GROUND, ground],
  [LEVELS.TERRACE, terrace],
]) {
  const pairs = [];
  for (let i = 0; i < tables.length; i += 1) {
    for (let j = i + 1; j < tables.length; j += 1) {
      const a = tableShapes(tables[i]);
      const b = tableShapes(tables[j]);
      const value = Math.min(...a.flatMap((sa) => b.map((sb) => gap(sa, sb))));
      pairs.push({ value, detail: `${tables[i].id}/${tables[j].id}` });
    }
  }
  const worst = worstOf(pairs);
  report(worst.value >= TABLE_GAP, `écart entre tables — ${level}`, fmt(worst));
}

// --- 5. Mobilier fixe : rien dans un mur, une paroi courbe ou une colonne ----------
const fixed = worstOf(
  [
    box(BANQUETTE.minX - 0.16, BANQUETTE.maxX + 0.16, -INNER_FACE.z, BANQUETTE.front, 'banquette'),
    ...fixtureShapes(),
  ].map((s) => {
    const e = envelopeGap(s);
    return { value: e.value, detail: `${s.id} / ${e.what}` };
  })
);
report(fixed.value >= 0, 'mobilier fixe hors des murs et des parois courbes', fmt(fixed));

const kitchen = DOOR_CLEARANCES.find((d) => d.id === 'kitchen');
report(
  BANQUETTE.maxX + 0.16 <= kitchen.minX,
  'la banquette laisse la porte de la cuisine libre',
  `${(kitchen.minX - BANQUETTE.maxX - 0.16).toFixed(2)} m`
);

const benches = ground.filter(isBenchTable).map((t) => t.id);
report(benches.length >= 4, 'tables adossées à la banquette', benches.join(' '));

// --- 6. Terrasse : centres à distance des haies --------------------------------------
const { terrace: deck } = ROOM_ANCHORS;
const deckWorst = worstOf(
  terrace.map((t) => ({
    value: Math.min(t.x - deck.minX, deck.maxX - t.x, t.z - deck.minZ, deck.maxZ - t.z),
    detail: t.id,
  }))
);
report(deckWorst.value >= ROOM_LAYOUT.WALL_CLEARANCE, 'terrasse : dégagement des haies', fmt(deckWorst));

// --- 7. Hauteurs praticables -----------------------------------------------------------
for (const [label, x, z, expected] of [
  ['nef au centre', 0, 0, 0],
  ['nef sous la voûte est', 9.5, -3, 0],
  ['terrasse', 0, 12, 0],
  ['hors zone', 0, 20, null],
]) {
  const value = surfaceHeightAt(x, z);
  report(value === expected, `hauteur praticable — ${label}`, String(value));
}
report(ROOM_LAYOUT.HEIGHT >= 7.5, 'hauteur de nef', `${ROOM_LAYOUT.HEIGHT} m`);

// --- 8. Zones : chaque filtre de la recherche de place mène à au moins une table ----------
const emptyZones = Object.values(ZONES).filter((zone) => !TABLE_CATALOGUE.some((t) => t.zone === zone));
report(
  emptyZones.length === 0,
  'chaque zone proposée a au moins une table',
  emptyZones.join(' ') || 'toutes'
);

// --- Résumé ------------------------------------------------------------------------------
console.log('');
console.log(
  `Nef ${ROOM_LAYOUT.WIDTH} × ${ROOM_LAYOUT.DEPTH} m · ${ground.length} tables en salle, ${terrace.length} en terrasse`
);
if (failures.length === 0) {
  console.log('Plan conforme.');
  process.exit(0);
}
console.log(`Plan NON conforme : ${failures.join(', ')}`);
process.exit(1);
