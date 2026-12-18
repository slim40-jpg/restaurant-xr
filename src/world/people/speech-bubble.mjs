/**
 * @file    src/world/people/speech-bubble.mjs
 * @brief   Bulle de dialogue au-dessus d'un personnage (sprite toujours face à l'utilisateur).
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    Fait parler le portier et l'hôtesse, lisible à l'écran comme dans le casque.
 */

import * as THREE from 'three';

/**
 * Dessine le texte sur un canvas, avec retour à la ligne.
 * @param {CanvasRenderingContext2D} ctx Contexte 2D.
 * @param {string} text Texte.
 * @returns {void}
 */
function drawBubble(ctx, text) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(250, 245, 236, 0.96)';
  ctx.strokeStyle = 'rgba(140, 31, 40, 0.9)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(6, 6, width - 12, height - 40, 28);
  ctx.moveTo(width / 2 - 18, height - 34);
  ctx.lineTo(width / 2, height - 8);
  ctx.lineTo(width / 2 + 18, height - 34);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1d1410';
  ctx.font = '600 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const words = text.split(' ');
  const lines = [''];
  for (const word of words) {
    const candidate = `${lines[lines.length - 1]} ${word}`.trim();
    if (ctx.measureText(candidate).width > width - 70 && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = candidate;
  }
  const lineHeight = 40;
  const top = (height - 34) / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.slice(0, 3).forEach((line, i) => ctx.fillText(line, width / 2, top + i * lineHeight));
}

/**
 * Crée une bulle attachée à un parent (racine du personnage).
 * @param {import('three').Object3D} parent Racine du personnage.
 * @param {number} [height=2.15] Hauteur de la bulle au-dessus des pieds (repère du parent).
 * @returns {{ say: (text: string, seconds?: number) => void, update: (dt: number) => void,
 *   sprite: THREE.Sprite }} Bulle.
 */
export function createSpeechBubble(parent, height = 2.15) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.5, 0.47, 1);
  sprite.position.y = height;
  sprite.visible = false;
  sprite.renderOrder = 10;
  parent.add(sprite);
  let remaining = 0;

  return {
    sprite,
    say(text, seconds = 4) {
      drawBubble(ctx, text);
      texture.needsUpdate = true;
      remaining = seconds;
      sprite.visible = true;
      material.opacity = 1;
    },
    update(dt) {
      if (remaining <= 0) return;
      remaining -= dt;
      material.opacity = Math.min(1, remaining / 0.4);
      if (remaining <= 0) sprite.visible = false;
    },
  };
}
