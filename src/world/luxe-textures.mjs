/**
 * @file    src/world/luxe-textures.mjs
 * @brief   Textures procédurales du décor luxe : parquet point de Hongrie, marbres veinés, cannelures.
 * @author  Wassim Hajji (assisté par Claude) — Monde 3D
 * @date    2026-12-18
 * @role    Dessinées une fois en canvas, à graine fixe : aucune image à télécharger, rendu identique
 *          à chaque visite. Sans DOM (tests Node), une texture neutre 1×1 est renvoyée.
 */

import * as THREE from 'three/webgpu';

import { createRng } from './people/rng.mjs';

/**
 * Crée un canvas et son contexte, ou `null` hors navigateur.
 * @param {number} size Côté en pixels.
 * @returns {{ canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D }|null} Canvas prêt.
 */
function surface(size) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  return ctx ? { canvas, ctx } : null;
}

/**
 * Emballe un canvas en texture répétable.
 * @param {HTMLCanvasElement|null} canvas Canvas source.
 * @param {boolean} [color=true] `true` pour une carte de couleur (sRGB).
 * @returns {THREE.Texture} Texture.
 */
function wrap(canvas, color = true) {
  const texture = canvas
    ? new THREE.CanvasTexture(canvas)
    : new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Parquet chêne fumé en point de Hongrie, lames légèrement dépareillées.
 *
 * Construction exacte : une « chaîne » alterne une lame horizontale (L × w) et une verticale
 * (w × L) le long de la diagonale ; les chaînes sont décalées de (L, −L). Avec L = 128 et
 * w = 32, le motif est périodique sur 1024 px, donc la texture se répète sans couture.
 * La texture est ensuite tournée de 45° pour obtenir les chevrons classiques.
 * @param {number} [seed=11] Graine.
 * @returns {THREE.Texture} Carte de couleur.
 */
export function herringboneTexture(seed = 11) {
  const s = surface(1024);
  if (s) {
    const { ctx } = s;
    const rng = createRng(seed);
    const L = 128;
    const w = 32;
    ctx.fillStyle = '#20150e';
    ctx.fillRect(0, 0, 1024, 1024);
    const plank = (x, y, width, height) => {
      const shade = 0.78 + rng() * 0.34;
      ctx.fillStyle = `rgb(${Math.round(112 * shade)},${Math.round(78 * shade)},${Math.round(52 * shade)})`;
      ctx.fillRect(x + 1, y + 1, width - 2, height - 2);
      ctx.strokeStyle = `rgba(35,22,12,${0.1 + rng() * 0.12})`;
      const horizontal = width > height;
      for (let k = 0; k < 3; k += 1) {
        const offset = 4 + rng() * ((horizontal ? height : width) - 8);
        ctx.beginPath();
        if (horizontal) {
          ctx.moveTo(x + 4, y + offset);
          ctx.lineTo(x + width - 4, y + offset + (rng() - 0.5) * 2);
        } else {
          ctx.moveTo(x + offset, y + 4);
          ctx.lineTo(x + offset + (rng() - 0.5) * 2, y + height - 4);
        }
        ctx.stroke();
      }
    };
    for (let c = -10; c <= 10; c += 1) {
      for (let n = -48; n <= 48; n += 1) {
        const x = n * w + c * L;
        const y = n * w - c * L;
        if (x > 1024 || y > 1024 || x + L < 0 || y + L + w < 0) continue;
        plank(x, y, L, w);
        plank(x, y + w, w, L);
      }
    }
  }
  const texture = wrap(s?.canvas ?? null);
  texture.center.set(0.5, 0.5);
  texture.rotation = Math.PI / 4;
  return texture;
}

/**
 * Marbre veiné : fond uni, veines en marche aléatoire adoucies par un flou.
 * @param {{ base: string, vein: string, accent: string, seed?: number }} colors Teintes CSS.
 * @returns {THREE.Texture} Carte de couleur.
 */
export function marbleTexture({ base, vein, accent, seed = 5 }) {
  const s = surface(1024);
  if (s) {
    const { ctx } = s;
    const rng = createRng(seed);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 1024, 1024);
    const strokeVein = (color, width, blur, count) => {
      ctx.filter = `blur(${blur}px)`;
      ctx.strokeStyle = color;
      for (let v = 0; v < count; v += 1) {
        let x = rng() * 1024;
        let y = rng() * 1024;
        let angle = rng() * Math.PI * 2;
        ctx.lineWidth = width * (0.5 + rng());
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let step = 0; step < 90; step += 1) {
          angle += (rng() - 0.5) * 0.5;
          x += Math.cos(angle) * 14;
          y += Math.sin(angle) * 14;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    };
    strokeVein(vein, 6, 6, 10);
    strokeVein(vein, 1.6, 0.6, 18);
    strokeVein(accent, 1.2, 0.4, 6);
    ctx.filter = 'none';
  }
  return wrap(s?.canvas ?? null);
}

/**
 * Cannelures verticales (lambris, façades de bar) : bandes ombrées en dégradé.
 * Sert de carte de couleur multiplicative (teintée par la couleur de la matière).
 * @param {number} [flutes=16] Nombre de cannelures sur la largeur.
 * @returns {THREE.Texture} Carte en niveaux de gris.
 */
export function flutedTexture(flutes = 16) {
  const s = surface(512);
  if (s) {
    const { ctx } = s;
    const w = 512 / flutes;
    for (let i = 0; i < flutes; i += 1) {
      const gradient = ctx.createLinearGradient(i * w, 0, (i + 1) * w, 0);
      gradient.addColorStop(0, '#7a7a7a');
      gradient.addColorStop(0.35, '#ffffff');
      gradient.addColorStop(0.75, '#d6d6d6');
      gradient.addColorStop(1, '#6a6a6a');
      ctx.fillStyle = gradient;
      ctx.fillRect(i * w, 0, w, 512);
    }
  }
  return wrap(s?.canvas ?? null, false);
}
