/**
 * @file    src/world/people/body-shape.mjs
 * @brief   Silhouette continue : buste, cou, bras, mains avec pouce, jambes, chaussures, jupe, manteau.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Sections anatomiques (épaule, biceps, coude, mollet, genou…) pour 1,75 m, au repos bras
 *          le long du corps. Les poids fondent chaque pièce entre deux os : le coude plie la peau,
 *          la cuisse assise reste soudée au bassin. Silhouette féminine : hanches, poitrine, épaules.
 */

import * as THREE from 'three';

import { drape, shoe } from './clothing-shape.mjs';
import { blob, finish, ladder, loft, smooth } from './loft.mjs';
import { armPainter, isFeminine, legPainter, neckPainter, torsoPainter } from './outfit.mjs';

const SIDES = [
  ['L', 1],
  ['R', -1],
];

/** Poids du buste : cou, dos, bassin, et bas des fesses qui suit les cuisses. */
function torsoWeights() {
  const spine = ladder(
    ['neck', 'spine', 'hips'],
    [
      [1.47, 1.435],
      [1.03, 0.95],
    ]
  );
  return (x, y, z) => {
    if (y >= 0.86) return spine(x, y, z);
    const s = 0.55 * smooth((0.86 - y) / 0.08) * smooth((Math.abs(x) - 0.03) / 0.06);
    return [
      ['hips', 1 - s],
      [x >= 0 ? 'hipL' : 'hipR', s],
    ];
  };
}

/** Buste et bassin d'un seul tenant. */
function torso(look, b, fem) {
  const hp = fem ? 1.1 : 1;
  const sh = fem ? 0.9 : 1;
  const ch = fem ? 1.16 : 1;
  const d = 0.4 + 0.6 * b;
  const keys = [
    { y: 0.74, rx: 0.03 },
    { y: 0.77, rx: 0.11 * hp, rz: 0.085, rb: 0.1 },
    { y: 0.83, rx: 0.162 * hp, rz: 0.1, rb: 0.125 * hp },
    { y: 0.9, rx: 0.168 * hp, rz: 0.104, rb: 0.118 * hp },
    { y: 0.98, rx: 0.154 * (fem ? 1.02 : 1), rz: 0.1, rb: 0.098 },
    { y: 1.06, rx: 0.14 * (fem ? 0.9 : 1), rz: 0.098, rb: 0.09 },
    { y: 1.16, rx: 0.146, rz: 0.11 * ch, rb: 0.095 },
    { y: 1.25, rx: 0.155, rz: 0.124 * ch, rb: 0.1 },
    { y: 1.33, rx: 0.16 * sh, rz: 0.108, rb: 0.102 },
    { y: 1.385, rx: 0.172 * sh, rz: 0.088, rb: 0.09 },
    { y: 1.415, rx: 0.158 * sh, rz: 0.072, rb: 0.078 },
    { y: 1.442, rx: 0.1 * sh, rz: 0.058, rb: 0.064 },
    { y: 1.465, rx: 0.055, rz: 0.048, rb: 0.052 },
    { y: 1.478, rx: 0.02 },
  ].map((k) => ({ ...k, rx: k.rx * b, rz: (k.rz ?? k.rx) * d, rb: (k.rb ?? k.rx) * d }));
  return finish(
    loft(keys, { segments: look.role === 'guest' ? 22 : 36, step: look.role === 'guest' ? 0.024 : 0.012 }),
    torsoPainter(look),
    torsoWeights()
  );
}

function neck(look) {
  const keys = [
    { y: 1.41, rx: 0.02 },
    { y: 1.42, rx: 0.052, rz: 0.05 },
    { y: 1.5, rx: 0.047, rz: 0.048, dz: 0.004 },
    { y: 1.565, rx: 0.045, rz: 0.045, dz: 0.012 },
    { y: 1.575, rx: 0.015, dz: 0.012 },
  ];
  const weigh = ladder(
    ['head', 'neck', 'spine'],
    [
      [1.55, 1.52],
      [1.46, 1.43],
    ]
  );
  return finish(loft(keys, { segments: 14, step: 0.03 }), neckPainter(look), weigh);
}

/** Bras d'un seul tenant (deltoïde, biceps, coude, avant-bras, poignet) et main avec pouce. */
function arm(look, b, fem, side, s) {
  const x = s * 0.19 * b * (fem ? 0.93 : 1);
  const k = fem ? 0.88 : 0.9 + 0.1 * b;
  const keys = [
    [1.428, 0.015, 0.015],
    [1.418, 0.042, 0.046],
    [1.39, 0.052, 0.054],
    [1.33, 0.047, 0.05],
    [1.24, 0.044, 0.047],
    [1.15, 0.037, 0.04],
    [1.11, 0.036, 0.037],
    [1.05, 0.039, 0.041],
    [0.97, 0.03, 0.036],
    [0.885, 0.02, 0.026],
    [0.86, 0.017, 0.022],
    [0.85, 0.006, 0.008],
  ].map(([y, rx, rz]) => ({ y, rx: rx * k, rz: rz * k, dx: x }));
  const weighArm = ladder(
    ['spine', `shoulder${side}`, `elbow${side}`, `wrist${side}`],
    [
      [1.47, 1.4],
      [1.14, 1.08],
      [0.885, 0.862],
    ]
  );
  const curl = (y) => (y < 0.76 ? -s * (0.76 - y) * 0.25 : 0);
  const hand = [
    [0.875, 0.015, 0.02],
    [0.86, 0.018, 0.03],
    [0.83, 0.019, 0.042],
    [0.79, 0.017, 0.044],
    [0.765, 0.014, 0.042],
    [0.73, 0.012, 0.038],
    [0.71, 0.01, 0.032],
    [0.698, 0.006, 0.02],
    [0.694, 0.002, 0.005],
  ].map(([y, rx, rz]) => ({ y, rx: rx * k, rz: rz * k, dx: x + curl(y) }));
  const weighHand = ladder([`elbow${side}`, `wrist${side}`], [[0.885, 0.865]]);
  return [
    finish(loft(keys, { segments: 12, step: 0.03 }), armPainter(look), weighArm),
    finish(loft(hand, { segments: 12, step: 0.02 }), look.skin, weighHand),
    finish(
      blob([0.011, 0.028, 0.012], [x - s * 0.006, 0.8, 0.036 * k], [-0.4, 0, s * 0.25], 8),
      look.skin,
      `wrist${side}`
    ),
  ];
}

/** Jambe d'un seul tenant (cuisse, genou, mollet, cheville) ; droite et large sous un pantalon. */
function leg(look, b, fem, side, s) {
  const x = s * 0.095 * b * (fem ? 1.04 : 1);
  const pants = !look.skirt;
  const keys = [
    [0.935, 0.02, 0.02, 0.02],
    [0.915, 0.07, 0.075, 0.08],
    [0.84, 0.075, 0.078, 0.085],
    [0.72, 0.064, 0.068, 0.068],
    [0.58, 0.054, 0.056, 0.054],
    [0.47, 0.047, 0.052, 0.046],
    [0.4, pants ? 0.05 : 0.046, pants ? 0.048 : 0.044, pants ? 0.052 : 0.056],
    [0.3, pants ? 0.048 : 0.042, pants ? 0.046 : 0.04, pants ? 0.048 : 0.05],
    [0.17, pants ? 0.046 : 0.031, pants ? 0.046 : 0.033, pants ? 0.046 : 0.033],
    [0.08, pants ? 0.046 : 0.026, pants ? 0.048 : 0.029, pants ? 0.046 : 0.029],
    [0.06, 0.012, 0.012, 0.012],
  ].map(([y, rx, rz, rb]) => ({ y, rx: rx * b, rz: rz * b, rb: rb * b, dx: x }));
  const weigh = ladder(
    ['hips', `hip${side}`, `knee${side}`],
    [
      [0.93, 0.86],
      [0.48, 0.41],
    ]
  );
  return finish(loft(keys, { segments: 14, step: 0.04 }), legPainter(look), weigh);
}

/**
 * Toutes les pièces du corps (hors tête), prêtes à fusionner.
 * @param {ReturnType<import('./appearance.mjs').generateAppearance>} look Apparence.
 * @returns {THREE.BufferGeometry[]} Pièces peintes et pondérées.
 */
export function bodyParts(look) {
  const fem = isFeminine(look);
  const b = look.build;
  const parts = [torso(look, b, fem), neck(look), ...drape(look)];
  for (const [side, s] of SIDES) {
    parts.push(...arm(look, b, fem, side, s), leg(look, b, fem, side, s), shoe(look, side, s, fem));
  }
  return parts;
}

/** Sphère englobante généreuse (assis, bras tendus) : évite de recalculer la peau au CPU. */
export const BODY_BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0.15), 1.15);
