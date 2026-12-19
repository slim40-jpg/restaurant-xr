/**
 * @file    src/world/people/clothing-shape.mjs
 * @brief   Pièces portées par-dessus le corps : chaussures, jupe trapèze, manteau long, tablier.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Le drapé est lié au bassin en haut et aux cuisses en bas : assis, la jupe et le tablier
 *          suivent les jambes au lieu de les laisser traverser le tissu.
 */

import { finish, loft, smooth } from './loft.mjs';
import { shoePainter } from './outfit.mjs';

/** Poids d'un vêtement ample (jupe, manteau, tablier) : bassin en haut, cuisses en bas. */
function drapeWeights(top = 0.88) {
  return (x, y) => {
    const t = smooth((top - y) / 0.3);
    const left = smooth((x + 0.06) / 0.12);
    return [
      ['hips', 1 - t],
      ['hipL', t * left],
      ['hipR', t * (1 - left)],
    ];
  };
}

/** Chaussure : talon, cambrure, bout arrondi, semelle à plat sur le sol. */
export function shoe(look, side, s, fem) {
  const w = fem ? 0.88 : 1;
  const keys = [
    [0, 0.01, 0.01, 0.01],
    [0.012, 0.032, 0.012, 0.05],
    [0.06, 0.04, 0.012, 0.066],
    [0.13, 0.042, 0.012, 0.058],
    [0.19, 0.046, 0.012, 0.04],
    [0.24, 0.04, 0.012, 0.028],
    [0.265, 0.022, 0.01, 0.016],
    [0.272, 0.004, 0.004, 0.004],
  ].map(([y, rx, rz, rb]) => ({ y: y * w, rx: rx * w, rz, rb }));
  const geometry = loft(keys, { segments: 12, step: 0.03 });
  geometry.rotateX(Math.PI / 2);
  geometry.translate(s * 0.097, 0.012, -0.075 * w);
  return finish(geometry, shoePainter(look), `knee${side}`);
}

/** Jupe trapèze, manteau long ou tablier de service. */
export function drape(look) {
  const parts = [];
  if (look.skirt)
    parts.push([
      [
        [0.55, 0.05, 0.05, 0.05],
        [0.56, 0.235, 0.17, 0.17],
        [0.8, 0.2, 0.14, 0.15],
        [0.95, 0.172, 0.12, 0.132],
        [1.025, 0.148, 0.105, 0.1],
        [1.04, 0.02, 0.02, 0.02],
      ],
      look.bottom,
    ]);
  if (look.coat)
    parts.push([
      [
        [0.5, 0.05, 0.05, 0.05],
        [0.51, 0.215, 0.15, 0.16],
        [0.8, 0.195, 0.13, 0.145],
        [1.04, 0.16, 0.115, 0.11],
        [1.06, 0.02, 0.02, 0.02],
      ],
      look.top,
    ]);
  if (look.apron)
    parts.push([
      [
        [0.42, 0.04, 0.01, 0.01, 0.1],
        [0.43, 0.17, 0.02, 0.015, 0.105],
        [0.9, 0.175, 0.02, 0.012, 0.11],
        [1.03, 0.16, 0.016, 0.012, 0.102],
        [1.04, 0.04, 0.01, 0.01, 0.1],
      ],
      look.apron,
    ]);
  return parts.map(([rows, color]) => {
    const keys = rows.map(([y, rx, rz, rb, dz = 0]) => ({ y, rx, rz, rb, dz }));
    return finish(loft(keys, { segments: 20, step: 0.05 }), color, drapeWeights());
  });
}
