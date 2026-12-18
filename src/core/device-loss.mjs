/**
 * @file    src/core/device-loss.mjs
 * @brief   Perte du périphérique WebGPU : détectée, signalée, et sans cascade d'erreurs.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Three.js r187 ignore la raison `destroyed`, que Chromium donne pourtant quand son
 *          processus GPU disparaît (pilote réinitialisé, SwiftShader en CI…). Sans ce relais,
 *          chaque image appellerait un GPU mort. La boucle lit `isLost()` et cesse de rendre.
 */

/**
 * Surveille la perte d'un périphérique WebGPU.
 * @param {GPUDevice|undefined} device Périphérique accordé par l'adaptateur.
 * @param {(reason: string) => void} onLost Appelé une fois, avec la raison de la perte.
 * @returns {void}
 */
export function watchDeviceLoss(device, onLost) {
  if (!device) return;

  // Spécification : sur un périphérique perdu, popErrorScope() se résout avec null.
  // Chromium rejette (« Instance dropped ») : on rétablit ce comportement, et lui seul.
  const popErrorScope = device.popErrorScope.bind(device);
  const lostSoon = () => Promise.race([device.lost, new Promise((ok) => setTimeout(ok, 1000))]);
  device.popErrorScope = () =>
    popErrorScope().catch(async (error) => {
      if ((await lostSoon()) === undefined) throw error;
      return null;
    });

  void device.lost.then((info) => {
    const reason = info.reason || 'unknown';
    console.warn(`WebGPU : périphérique perdu (${reason}) — rendu suspendu, rechargez la page.`);
    onLost(reason);
  });
}
