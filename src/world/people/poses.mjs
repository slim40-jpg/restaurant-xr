/**
 * @file    src/world/people/poses.mjs
 * @brief   Poses de base (debout, assis, tabouret) et gestes superposés, avec amortissement.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Chaque image : pose de base + geste + micro-mouvements (respiration), puis les
 *          articulations convergent vers la cible (lissage exponentiel) : jamais de saut.
 */

/** Articulations pilotées, et donc lissées. */
export const DRIVEN = Object.freeze([
  'spine',
  'neck',
  'head',
  'shoulderL',
  'shoulderR',
  'elbowL',
  'elbowR',
  'wristL',
  'wristR',
  'hipL',
  'hipR',
  'kneeL',
  'kneeR',
]);

/** Cible vide : toutes les rotations à zéro. */
export function emptyTarget() {
  const target = {};
  for (const name of DRIVEN) target[name] = { x: 0, y: 0, z: 0 };
  target.hipsY = null;
  target.hipsZ = 0;
  target.hipsBob = 0;
  return target;
}

/**
 * Remet une cible à zéro sans allocation (appelée à chaque image, pour chaque personnage).
 * @param {object} target Cible créée par `emptyTarget`.
 * @returns {object} La même cible.
 */
export function resetTarget(target) {
  for (const name of DRIVEN) {
    const r = target[name];
    r.x = 0;
    r.y = 0;
    r.z = 0;
  }
  target.hipsY = null;
  target.hipsZ = 0;
  target.hipsBob = 0;
  return target;
}

/**
 * Pose de base.
 * @param {'stand'|'sit'|'stool'} kind Posture.
 * @param {object} t Cible à remplir (voir `emptyTarget`).
 * @returns {object} La cible, modifiée.
 */
export function basePose(kind, t) {
  t.shoulderL.z = 0.08;
  t.shoulderR.z = -0.08;
  t.elbowL.x = -0.12;
  t.elbowR.x = -0.12;
  if (kind === 'stand') return t;

  if (kind === 'sit') {
    t.hipsY = 0.52; // assise de chaise à 0,50 m (furniture.mjs)
    t.hipsZ = -0.02;
    t.hipL.x = t.hipR.x = -1.5;
    t.kneeL.x = t.kneeR.x = 1.42;
    t.spine.x = 0.1;
  } else {
    t.hipsY = 0.8; // tabouret haut à 0,77 m (elnacional.mjs)
    t.hipL.x = t.hipR.x = -1.25;
    t.kneeL.x = t.kneeR.x = 1.75;
    t.spine.x = 0.06;
  }
  // Avant-bras posés sur le plateau, mains vers le centre de la table.
  t.shoulderL.x = t.shoulderR.x = -0.42;
  t.elbowL.x = t.elbowR.x = -1.15;
  t.shoulderL.y = -0.25;
  t.shoulderR.y = 0.25;
  return t;
}

/**
 * Superpose la respiration et les micro-mouvements de la tête.
 * @param {object} t Cible.
 * @param {number} time Temps en secondes, déjà décalé par personnage.
 * @returns {void}
 */
export function addIdle(t, time) {
  t.spine.x += Math.sin(time * 1.6) * 0.012;
  t.head.y += Math.sin(time * 0.37) * 0.12 + Math.sin(time * 0.91) * 0.05;
  t.head.x += Math.sin(time * 0.53) * 0.04;
}

/**
 * Cycle de marche : jambes, genoux, balancier des bras, rebond du bassin.
 * @param {object} t Cible.
 * @param {number} phase Phase en radians (2π par foulée double).
 * @param {number} amount Intensité 0..1 (0 = à l'arrêt).
 * @param {boolean} [carrying=false] Bras gauche occupé (plateau).
 * @returns {void}
 */
export function addWalk(t, phase, amount, carrying = false) {
  const s = Math.sin(phase);
  t.hipL.x += 0.5 * s * amount;
  t.hipR.x -= 0.5 * s * amount;
  t.kneeL.x += Math.max(0, Math.sin(phase - 1.3)) * 0.9 * amount;
  t.kneeR.x += Math.max(0, Math.sin(phase + Math.PI - 1.3)) * 0.9 * amount;
  t.shoulderR.x += 0.35 * s * amount;
  if (!carrying) t.shoulderL.x -= 0.35 * s * amount;
  t.spine.y += 0.06 * s * amount;
  t.hipsBob = Math.abs(Math.cos(phase)) * 0.03 * amount;
}

/** Plateau porté à hauteur de poitrine, avant-bras gauche horizontal. */
export function addTray(t) {
  t.shoulderL.x = -0.2;
  t.shoulderL.z = 0.32;
  t.elbowL.x = -1.37;
  t.elbowL.y = 0.4;
}

/**
 * Fait converger le squelette vers la cible.
 * @param {{ joints: Record<string, import('three').Object3D> }} person Personnage.
 * @param {object} t Cible complète.
 * @param {number} dt Pas de temps (s).
 * @param {number} [stiffness=8] Raideur : plus grand = plus vif.
 * @returns {void}
 */
export function applyTarget(person, t, dt, stiffness = 8) {
  const a = 1 - Math.exp(-stiffness * dt);
  for (const name of DRIVEN) {
    const r = person.joints[name].rotation;
    const g = t[name];
    r.x += (g.x - r.x) * a;
    r.y += (g.y - r.y) * a;
    r.z += (g.z - r.z) * a;
  }
  const hips = person.joints.hips.position;
  const baseY = (t.hipsY ?? 0.9 * person.root.scale.y) / person.root.scale.y + (t.hipsBob ?? 0);
  hips.y += (baseY - hips.y) * a;
  hips.z += (t.hipsZ - hips.z) * a;
}
