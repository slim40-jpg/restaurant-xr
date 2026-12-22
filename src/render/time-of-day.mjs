/**
 * @file    src/render/time-of-day.mjs
 * @brief   Part de nuit du créneau, partagée par le GPU : lampes, flaques de lumière, fenêtres de la rue.
 * @author  Wassim Hajji — Rendu
 * @date    2026-12-22
 * @role    Un seul uniform TSL, écrit par render/daylight.mjs quand l'heure change, lu directement par
 *          les matériaux qui s'allument le soir. Aucun objet n'a besoin d'une boucle JavaScript.
 */

import { uniform } from 'three/tsl';

/** 1 = nuit (lampes allumées, fenêtres éclairées), 0 = plein jour. */
export const night = uniform(1);
