/**
 * @file    src/world/people/gestures.mjs
 * @brief   Bibliothèque de gestes superposables à une pose : manger, boire, parler, servir, trancher…
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Chaque geste ajoute des angles pondérés à la cible ; aucun geste ne remplace la pose.
 */

/**
 * Gestes de table. `k` est le poids du geste (0..1), `time` le temps local.
 * @param {object} t Cible.
 * @param {'eat'|'drink'|'talk'|'laugh'|'toast'|'wave'|'serve'|'wipe'|'shake'|'slice'|'shuck'} gesture Geste.
 * @param {number} time Temps en secondes.
 * @param {number} [k=1] Poids.
 * @returns {void}
 */
export function addGesture(t, gesture, time, k = 1) {
  switch (gesture) {
    case 'eat': {
      const lift = (1 - Math.cos(time * 2.6)) / 2; // 0 = assiette, 1 = bouche
      t.shoulderR.x += (-0.35 - 0.45 * lift) * k;
      t.elbowR.x += (-0.3 - 0.95 * lift) * k;
      t.head.x += (0.18 - 0.15 * lift) * k;
      break;
    }
    case 'drink':
      t.shoulderL.x += -0.6 * k;
      t.elbowL.x += -1.1 * k;
      t.shoulderL.y += 0.25 * k;
      t.head.x += -0.22 * k;
      break;
    case 'talk':
      t.elbowR.x += (-0.35 + Math.sin(time * 3.1) * 0.25) * k;
      t.shoulderR.z += Math.sin(time * 1.7) * -0.12 * k;
      t.wristR.z += Math.sin(time * 4.3) * 0.3 * k;
      t.head.x += Math.sin(time * 5.2) * 0.06 * k;
      break;
    case 'laugh':
      t.spine.x += -0.16 * k;
      t.head.x += (-0.28 + Math.sin(time * 17) * 0.05) * k;
      t.shoulderL.x += Math.sin(time * 17) * 0.04 * k;
      t.shoulderR.x += Math.sin(time * 17) * 0.04 * k;
      break;
    case 'toast':
      t.shoulderL.x += -1.15 * k;
      t.elbowL.x += 0.6 * k;
      t.head.x += -0.12 * k;
      break;
    case 'wave':
      t.shoulderR.x += -0.4 * k;
      t.shoulderR.z += -2.3 * k;
      t.elbowR.z += (Math.sin(time * 9) * 0.35 - 0.3) * k;
      break;
    case 'serve':
      t.shoulderR.x += -0.85 * k;
      t.elbowR.x += -0.5 * k;
      t.spine.x += 0.22 * k;
      t.head.x += 0.25 * k;
      break;
    case 'wipe':
      t.shoulderR.x += (-0.75 + Math.sin(time * 4) * 0.12) * k;
      t.shoulderR.y += Math.cos(time * 4) * 0.3 * k;
      t.elbowR.x += -0.7 * k;
      t.spine.x += 0.15 * k;
      t.head.x += 0.3 * k;
      break;
    case 'shake':
      t.shoulderL.x += -1.3 * k;
      t.shoulderR.x += -1.3 * k;
      t.elbowL.x += (-1.0 + Math.sin(time * 22) * 0.25) * k;
      t.elbowR.x += (-1.0 + Math.sin(time * 22) * 0.25) * k;
      break;
    case 'slice':
      t.shoulderR.x += -0.7 * k;
      t.elbowR.x += (-0.9 + Math.sin(time * 3) * 0.4) * k;
      t.shoulderL.x += -0.6 * k;
      t.elbowL.x += -0.8 * k;
      t.spine.x += 0.12 * k;
      t.head.x += 0.35 * k;
      break;
    case 'shuck':
      t.shoulderR.x += -0.55 * k;
      t.elbowR.x += (-1.2 + Math.sin(time * 6) * 0.2) * k;
      t.shoulderL.x += -0.5 * k;
      t.elbowL.x += -1.25 * k;
      t.head.x += 0.4 * k;
      break;
    default:
      break;
  }
}
