/**
 * @file    src/world/city-textures.mjs
 * @brief   Façades d'immeubles peintes en canvas : pierre, persiennes, balcons de fer, vitrines, et leur
 *          carte de fenêtres allumées.
 * @author  Wassim Hajji — Monde 3D
 * @date    2026-12-22
 * @role    Une façade = deux textures de même gabarit : l'albedo (jour) et la lueur (nuit) qui dit quelles
 *          fenêtres sont allumées, chaudes ou bleutées. Le gabarit tient 4 travées × 7 niveaux (rez-de-
 *          chaussée commerçant + 6 étages) : un immeuble moins haut n'en montre que le bas.
 */

import * as THREE from 'three/webgpu';

/** Gabarit d'une texture : travées, niveaux, taille réelle couverte (m). */
export const FACADE_GRID = Object.freeze({ bays: 4, floors: 7, bayWidth: 2.6, floorHeight: 3.2 });
const PX = Object.freeze({ width: 512, height: 1024 });

/** Trois immeubles types : pierre crème, ocre catalan, enduit gris-bleu. */
export const FACADE_STYLES = Object.freeze([
  Object.freeze({ wall: '#cdbfa6', trim: '#b5a587', shutter: '#3f5b45', shop: '#2c2420', seed: 3 }),
  Object.freeze({ wall: '#c9946a', trim: '#a8764f', shutter: '#5a3a2a', shop: '#1f2a2c', seed: 17 }),
  Object.freeze({ wall: '#9ea6ab', trim: '#7f888e', shutter: '#2f3d4a', shop: '#2b2226', seed: 29 }),
]);

/** Générateur pseudo-aléatoire déterministe : la même rue à chaque visite. */
function seeded(seed) {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Couleur d'une fenêtre allumée : surtout chaude, parfois la lueur bleue d'un écran. */
function windowLight(rand) {
  if (rand() < 0.16) return `rgba(150,175,255,${0.55 + rand() * 0.3})`;
  return `rgba(255,${190 + Math.floor(rand() * 30)},${120 + Math.floor(rand() * 40)},${0.6 + rand() * 0.4})`;
}

/** Fenêtre allumée : lumière plus forte vers le plafonnier, rideaux à demi tirés sur les côtés. */
function litWindow(g, rand, x, y, w, h) {
  const gradient = g.createLinearGradient(0, y, 0, y + h);
  const light = windowLight(rand);
  gradient.addColorStop(0, light);
  gradient.addColorStop(1, light.replace(/[\d.]+\)$/, '0.25)'));
  g.fillStyle = gradient;
  g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(0,0,0,0.55)';
  const curtain = w * (0.15 + rand() * 0.2);
  g.fillRect(x, y, curtain, h);
  g.fillRect(x + w - curtain, y, curtain, h);
}

/**
 * Peint une façade et sa carte de lueur.
 * @param {{ wall: string, trim: string, shutter: string, shop: string, seed: number }} style Style d'immeuble.
 * @returns {{ albedo: THREE.CanvasTexture, glow: THREE.CanvasTexture }} Textures répétables en largeur.
 */
export function paintFacade(style) {
  const make = () => Object.assign(document.createElement('canvas'), PX);
  const albedoCanvas = make();
  const glowCanvas = make();
  const a = albedoCanvas.getContext('2d');
  const g = glowCanvas.getContext('2d');
  const rand = seeded(style.seed);
  const bayW = PX.width / FACADE_GRID.bays;
  const floorH = PX.height / FACADE_GRID.floors;

  a.fillStyle = style.wall;
  a.fillRect(0, 0, PX.width, PX.height);
  g.fillStyle = '#000';
  g.fillRect(0, 0, PX.width, PX.height);

  for (let floor = 0; floor < FACADE_GRID.floors; floor += 1) {
    const top = PX.height - (floor + 1) * floorH;
    a.fillStyle = style.trim;
    a.fillRect(0, top + floorH - 6, PX.width, 6);
    for (let bay = 0; bay < FACADE_GRID.bays; bay += 1) {
      const left = bay * bayW;
      if (floor === 0) {
        // Rez-de-chaussée : vitrine sous un bandeau, allumée le soir.
        a.fillStyle = style.shop;
        a.fillRect(left + 10, top + 34, bayW - 20, floorH - 40);
        a.fillStyle = style.trim;
        a.fillRect(left + 4, top + 18, bayW - 8, 14);
        if (rand() < 0.75) {
          g.fillStyle = `rgba(255,${185 + Math.floor(rand() * 35)},130,0.5)`;
          g.fillRect(left + 12, top + 36, bayW - 24, floorH - 44);
        }
        continue;
      }
      // Porte-fenêtre à persiennes et balcon de fer forgé.
      const wx = left + bayW * 0.3;
      const ww = bayW * 0.4;
      const wy = top + floorH * 0.18;
      const wh = floorH * 0.64;
      a.fillStyle = style.trim;
      a.fillRect(wx - 6, wy - 8, ww + 12, wh + 10);
      a.fillStyle = '#20262b';
      a.fillRect(wx, wy, ww, wh);
      a.fillStyle = style.shutter;
      const open = rand() < 0.6;
      a.fillRect(wx - (open ? 14 : 0), wy, open ? 12 : ww / 2, wh);
      a.fillRect(wx + ww + (open ? 2 : -ww / 2), wy, open ? 12 : ww / 2, wh);
      a.strokeStyle = '#1b1b1b';
      a.lineWidth = 3;
      a.strokeRect(wx - 10, wy + wh - 22, ww + 20, 22);
      for (let bar = wx - 8; bar < wx + ww + 10; bar += 7) a.fillRect(bar, wy + wh - 22, 1.5, 22);
      if (open && rand() < 0.55) litWindow(g, rand, wx + 2, wy + 2, ww - 4, wh - 26);
    }
  }
  a.fillStyle = style.trim;
  a.fillRect(0, 0, PX.width, 10);

  const texture = (canvas) => {
    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    result.wrapS = THREE.RepeatWrapping;
    result.anisotropy = 4;
    return result;
  };
  return { albedo: texture(albedoCanvas), glow: texture(glowCanvas) };
}
