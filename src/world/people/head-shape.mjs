/**
 * @file    src/world/people/head-shape.mjs
 * @brief   Tête sculptée : crâne, mâchoire, yeux (blanc, iris, paupière), nez, lèvres, oreilles,
 *          chevelures, coiffes et lunettes.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Les cheveux sont une coque qui épouse le crâne : rentrée sous le front et devant les
 *          oreilles, elle dessine une vraie ligne d'implantation. Tout est lié à l'os `head`, sauf
 *          les cheveux longs qui tombent dans le dos et suivent le cou.
 */

import * as THREE from 'three';

import { blob, finish, ladder, loft, mix } from './loft.mjs';
import { headPainter, lipColor } from './outfit.mjs';

/** Sections du crâne, du menton au sommet (repère du personnage, 1,75 m). */
export const HEAD_KEYS = Object.freeze([
  { y: 1.53, rx: 0.018, rz: 0.018, rb: 0.018, dz: 0.03 },
  { y: 1.545, rx: 0.042, rz: 0.05, rb: 0.04, dz: 0.03 },
  { y: 1.565, rx: 0.058, rz: 0.076, rb: 0.058, dz: 0.02 },
  { y: 1.59, rx: 0.066, rz: 0.09, rb: 0.074, dz: 0.012 },
  { y: 1.62, rx: 0.073, rz: 0.098, rb: 0.088, dz: 0.008 },
  { y: 1.65, rx: 0.077, rz: 0.097, rb: 0.098, dz: 0.004 },
  { y: 1.68, rx: 0.078, rz: 0.093, rb: 0.102, dz: 0 },
  { y: 1.71, rx: 0.074, rz: 0.085, rb: 0.099, dz: -0.004 },
  { y: 1.735, rx: 0.06, rz: 0.066, rb: 0.08, dz: -0.008 },
  { y: 1.752, rx: 0.032, rz: 0.034, rb: 0.044, dz: -0.01 },
  { y: 1.758, rx: 0.004, rz: 0.004, rb: 0.004, dz: -0.01 },
]);

const DARK = 0x1a1410;
const EYE_WHITE = 0xece6de;
const IRIS = [0x3b2a1e, 0x4a6378, 0x4f6a3e, 0x2a1c14, 0x6b4a2a];

/** Visage : yeux, sourcils, nez, lèvres, oreilles. */
function face(look) {
  const iris = IRIS[Math.floor(look.tempo * 97) % IRIS.length];
  const lid = mix(look.skin, 0x000000, 0.08);
  const parts = [];
  for (const s of [1, -1]) {
    const x = s * 0.032;
    parts.push(
      finish(blob([0.0135, 0.0125, 0.0135], [x, 1.65, 0.086], [0, 0, 0], 8), EYE_WHITE, 'head'),
      finish(blob([0.0075, 0.0075, 0.004], [x, 1.65, 0.0985], [0, 0, 0], 6), iris, 'head'),
      finish(blob([0.0035, 0.0035, 0.002], [x, 1.65, 0.1022], [0, 0, 0], 5), DARK, 'head'),
      finish(blob([0.0148, 0.0075, 0.0145], [x, 1.6555, 0.0872], [-0.18, 0, 0], 8), lid, 'head'),
      finish(
        blob([0.019, 0.0042, 0.007], [s * 0.034, 1.6685, 0.0975], [0, 0, s * -0.12], 8),
        look.hair,
        'head'
      ),
      finish(blob([0.009, 0.024, 0.016], [s * 0.077, 1.636, 0.004], [0, s * 0.2, 0], 8), look.skin, 'head'),
      finish(blob([0.0085, 0.007, 0.008], [s * 0.012, 1.613, 0.104], [0, 0, 0], 6), look.skin, 'head')
    );
  }
  const lips = lipColor(look);
  parts.push(
    finish(blob([0.0105, 0.026, 0.012], [0, 1.638, 0.1], [-0.28, 0, 0], 8), look.skin, 'head'),
    finish(blob([0.013, 0.0115, 0.012], [0, 1.616, 0.111], [0, 0, 0], 8), look.skin, 'head'),
    finish(blob([0.021, 0.0055, 0.008], [0, 1.5925, 0.0975], [0, 0, 0], 8), lips, 'head'),
    finish(blob([0.019, 0.0065, 0.0085], [0, 1.5845, 0.096], [0, 0, 0], 8), lips, 'head')
  );
  return parts;
}

/**
 * Coque de cheveux épousant le crâne.
 * @param {number} from Hauteur basse de la coque.
 * @param {number} sides Hauteur sous laquelle les côtés rentrent (oreilles dégagées).
 * @param {number} grow Épaisseur (1 = ras, plus pour du volume).
 * @returns {import('three').BufferGeometry} Coque.
 */
function shell(from, sides, grow) {
  const keys = HEAD_KEYS.filter((k) => k.y >= from - 0.031).map((k) => ({
    y: Math.max(k.y, from) + (k.y > 1.74 ? 0.01 * grow : 0),
    rx: k.rx * (k.y < sides ? 0.9 : 1.07 * grow) + 0.002,
    rz: k.rz * (k.y < 1.72 ? 0.84 : 1.06 * grow),
    rb: k.rb * 1.08 * grow + 0.003,
    dz: k.dz,
  }));
  return loft(keys, { segments: 22, step: 0.014 });
}

/** Chevelure selon le style : courte, longue, chignon, carré, bouclée, chauve (couronne). */
function hair(look) {
  const c = look.hair;
  const style = look.hairStyle;
  if (style === 'bald') {
    const ring = shell(1.6, 1.66, 0.985);
    return [finish(ring, (x, y, z) => (y > 1.69 && z > -0.04 ? look.skin : c), 'head')];
  }
  if (style === 'curly') {
    const geometry = shell(1.6, 1.66, 1.12);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const bump = 1 + 0.06 * Math.sin(p.getX(i) * 160) * Math.sin(p.getY(i) * 150 + p.getZ(i) * 120);
      p.setXYZ(i, p.getX(i) * bump, 1.66 + (p.getY(i) - 1.66) * bump, p.getZ(i) * bump);
    }
    return [finish(geometry, c, 'head')];
  }
  const parts = [
    finish(shell(style === 'bob' ? 1.575 : 1.588, style === 'bob' ? 1.56 : 1.66, 1.03), c, 'head'),
  ];
  if (style === 'bun') parts.push(finish(blob([0.042, 0.038, 0.04], [0, 1.71, -0.1]), c, 'head'));
  if (style === 'long') {
    const keys = [
      [1.38, 0.03, 0.01, 0.02, -0.06],
      [1.4, 0.1, 0.03, 0.045, -0.07],
      [1.55, 0.095, 0.05, 0.07, -0.05],
      [1.66, 0.085, 0.06, 0.1, -0.01],
      [1.7, 0.03, 0.02, 0.03, -0.01],
    ].map(([y, rx, rz, rb, dz]) => ({ y, rx, rz, rb, dz }));
    const weigh = ladder(
      ['head', 'neck', 'spine'],
      [
        [1.58, 1.53],
        [1.47, 1.44],
      ]
    );
    parts.push(finish(loft(keys, { segments: 16, step: 0.03 }), c, weigh));
  }
  return parts;
}

/** Monture de lunettes : cercle fin devant un œil. */
const rim = (x) => new THREE.TorusGeometry(0.0185, 0.0022, 6, 18).scale(1, 0.82, 1).translate(x, 1.65, 0.106);

/** Coiffe de fonction (toque de chef, casquette de portier) et lunettes. */
function extras(look) {
  const parts = [];
  if (look.hat === 'toque') {
    parts.push(
      finish(blob([0.088, 0.04, 0.1], [0, 1.735, -0.004]), 0xf7f6f2, 'head'),
      finish(blob([0.12, 0.085, 0.13], [0, 1.8, -0.01], [0, 0, 0], 14), 0xf7f6f2, 'head')
    );
  } else if (look.hat === 'cap') {
    parts.push(
      finish(blob([0.09, 0.045, 0.104], [0, 1.735, -0.004]), look.top, 'head'),
      finish(blob([0.092, 0.008, 0.106], [0, 1.72, -0.004]), 0xc9a56b, 'head'),
      finish(blob([0.07, 0.006, 0.05], [0, 1.714, 0.1], [0.2, 0, 0]), 0x111114, 'head')
    );
  }
  if (look.glasses) {
    for (const s of [1, -1]) {
      parts.push(
        finish(rim(s * 0.032), 0x15151a, 'head'),
        finish(blob([0.0025, 0.0025, 0.05], [s * 0.074, 1.655, 0.06]), 0x15151a, 'head')
      );
    }
    parts.push(finish(blob([0.008, 0.002, 0.002], [0, 1.654, 0.112]), 0x15151a, 'head'));
  }
  return parts;
}

/**
 * Toutes les pièces de la tête, prêtes à fusionner.
 * @param {ReturnType<import('./appearance.mjs').generateAppearance>} look Apparence.
 * @returns {import('three').BufferGeometry[]} Pièces peintes et pondérées.
 */
export function headParts(look) {
  const skull = finish(loft(HEAD_KEYS, { segments: 24, step: 0.011 }), headPainter(look), 'head');
  return [skull, ...face(look), ...hair(look), ...extras(look)];
}
