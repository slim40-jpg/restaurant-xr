/**
 * @file    src/xr/haptics.mjs
 * @brief   Retour haptique des manettes WebXR (GamepadHapticActuator), avec motifs nommés.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Le toucher confirme ce que l'œil voit : survol d'une table, sélection, réservation.
 */

/** Motifs : suites de [intensité 0..1, durée ms, pause ms]. */
export const PATTERNS = Object.freeze({
  hover: [[0.15, 12, 0]],
  select: [[0.6, 40, 0]],
  success: [
    [0.5, 50, 70],
    [0.8, 90, 0],
  ],
  error: [
    [0.9, 30, 40],
    [0.9, 30, 40],
    [0.9, 30, 0],
  ],
  teleport: [[0.35, 25, 0]],
});

/**
 * Trouve l'actionneur haptique d'une source d'entrée (API standard puis variante historique).
 * @param {XRInputSource|null|undefined} source Source d'entrée.
 * @returns {{ pulse?: Function, playEffect?: Function }|null} Actionneur, ou `null`.
 */
export function actuatorOf(source) {
  const gamepad = source?.gamepad;
  if (!gamepad) return null;
  return gamepad.hapticActuators?.[0] ?? gamepad.vibrationActuator ?? null;
}

/**
 * Joue un motif sur une source d'entrée. Sans actionneur (mains, émulateur), ne fait rien.
 * @param {XRInputSource|null|undefined} source Source d'entrée.
 * @param {keyof typeof PATTERNS} name Motif.
 * @param {(fn: Function, ms: number) => unknown} [schedule=setTimeout] Planificateur (injectable).
 * @returns {boolean} `true` si un actionneur a été sollicité.
 */
export function playHaptic(source, name, schedule = setTimeout) {
  const actuator = actuatorOf(source);
  const steps = PATTERNS[name];
  if (!actuator || !steps) return false;
  let at = 0;
  for (const [intensity, duration, gap] of steps) {
    schedule(() => {
      if (typeof actuator.pulse === 'function') actuator.pulse(intensity, duration);
      else
        actuator.playEffect?.('dual-rumble', {
          duration,
          strongMagnitude: intensity,
          weakMagnitude: intensity,
        });
    }, at);
    at += duration + gap;
  }
  return true;
}
