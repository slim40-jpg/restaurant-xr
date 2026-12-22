/**
 * @file    src/interaction/camera-glide.mjs
 * @brief   Travelling de caméra le long d'une piste de clés (position + point visé), lissé en Catmull-Rom.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Moteur commun de l'arrivée cinématique et de la visite guidée : la caméra n'appartient
 *          au travelling que pendant sa course, le mode marche reprend la main à la dernière clé.
 */

/**
 * Vrai si le système demande moins d'animations (coupe franche au lieu d'un travelling).
 * @returns {boolean} `true` si `prefers-reduced-motion: reduce` est actif.
 */
export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Accélération puis freinage doux, de 0 à 1. */
export const easeInOut = (u) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u)));

/** Catmull-Rom uniforme entre `b` et `c`, `a` et `d` donnant les tangentes. */
function catmull(a, b, c, d, u) {
  const u2 = u * u;
  const u3 = u2 * u;
  return b.map(
    (_, i) =>
      0.5 *
      (2 * b[i] +
        (c[i] - a[i]) * u +
        (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * u2 +
        (3 * b[i] - a[i] - 3 * c[i] + d[i]) * u3)
  );
}

/**
 * Pose de la piste à l'instant `time`. Deux clés identiques à la suite font une pause.
 * @param {Array<{ t: number, pos: number[], look: number[] }>} keys Clés triées par `t` (secondes).
 * @param {number} time Instant en secondes.
 * @returns {{ pos: number[], look: number[] }} Position et point visé interpolés.
 */
export function sampleTrack(keys, time) {
  const last = keys.length - 1;
  if (time <= keys[0].t) return { pos: [...keys[0].pos], look: [...keys[0].look] };
  if (time >= keys[last].t) return { pos: [...keys[last].pos], look: [...keys[last].look] };
  let i = 0;
  while (keys[i + 1].t < time) i += 1;
  const [a, b, c, d] = [keys[Math.max(0, i - 1)], keys[i], keys[i + 1], keys[Math.min(last, i + 2)]];
  const u = (time - b.t) / (c.t - b.t);
  return { pos: catmull(a.pos, b.pos, c.pos, d.pos, u), look: catmull(a.look, b.look, c.look, d.look, u) };
}

/**
 * Piste d'un point de vue à un autre, en arc au-dessus des convives sur les longs trajets.
 * @param {{ pos: number[], look: number[] }} from Pose de départ.
 * @param {{ pos: number[], look: number[] }} to Pose d'arrivée.
 * @param {{ speed?: number, peak?: number, minSeconds?: number }} [options] Vitesse (m/s), hauteur du sommet.
 * @returns {Array<{ t: number, pos: number[], look: number[] }>} Trois clés : départ, sommet, arrivée.
 */
export function legTrack(from, to, { speed = 1.6, peak = 1.9, minSeconds = 1.6 } = {}) {
  const distance = Math.hypot(to.pos[0] - from.pos[0], to.pos[2] - from.pos[2]);
  const duration = Math.max(minSeconds, distance / speed);
  const mid = from.pos.map((v, i) => (v + to.pos[i]) / 2);
  if (distance > 3) mid[1] = Math.max(mid[1], peak);
  const midLook = from.look.map((v, i) => (v + to.look[i]) / 2);
  return [
    { t: 0, pos: [...from.pos], look: [...from.look] },
    { t: duration / 2, pos: mid, look: midLook },
    { t: duration, pos: [...to.pos], look: [...to.look] },
  ];
}

/**
 * Crée le travelling.
 * @param {{ camera: import('three').Camera }} deps Caméra pilotée pendant la course.
 * @returns {{ play: (keys: object[], options?: { loop?: boolean, ease?: boolean, onDone?: () => void }) => void,
 *   update: (dt: number) => boolean, finish: () => void, stop: () => void, active: () => boolean,
 *   progress: () => number }} Travelling ; `update` renvoie `true` tant qu'il tient la caméra.
 */
export function createGlide({ camera }) {
  let track = null;
  let elapsed = 0;

  function apply(time) {
    const total = track.keys.at(-1).t;
    const shaped = track.ease ? total * easeInOut(time / total) : time;
    const { pos, look } = sampleTrack(track.keys, shaped);
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.lookAt(look[0], look[1], look[2]);
  }

  function end() {
    const done = track.onDone;
    track = null;
    done();
  }

  return {
    play(keys, { loop = false, ease = true, onDone = () => {} } = {}) {
      track = { keys, loop, ease, onDone };
      elapsed = 0;
      if (keys.at(-1).t > 0) return apply(0);
      // Piste instantanée (moins d'animations) : coupe franche sur la dernière clé.
      const { pos, look } = keys.at(-1);
      camera.position.set(pos[0], pos[1], pos[2]);
      camera.lookAt(look[0], look[1], look[2]);
      end();
    },
    update(dt) {
      if (!track) return false;
      const total = track.keys.at(-1).t;
      elapsed += dt;
      if (track.loop) elapsed %= total;
      apply(Math.min(elapsed, total));
      if (!track.loop && elapsed >= total) end();
      return true;
    },
    /** Saute à la dernière clé et rend la main (bouton « Passer »). */
    finish() {
      if (!track) return;
      apply(track.keys.at(-1).t);
      end();
    },
    /** Interrompt sans rappel (le mode marche reprend là où est la caméra). */
    stop: () => (track = null),
    active: () => track !== null,
    progress: () => (track ? Math.min(1, elapsed / track.keys.at(-1).t) : 1),
  };
}
