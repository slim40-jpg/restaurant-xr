/**
 * @file    src/main.mjs
 * @brief   Point d'entrée : assemble les modules, branche les interactions et démarre le rendu.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Composition uniquement : aucune logique métier ici, chaque bloc délègue à son module.
 */

import { createLivingRestaurant } from './app/living-restaurant.mjs';
import { createVisit } from './app/visit.mjs';
import { createXRWiring } from './app/xr-wiring.mjs';
import { STATUS_ELEMENT_ID } from './config/constants.mjs';
import { registerServiceWorker } from './core/pwa.mjs';
import { createXRRenderer } from './core/renderer.mjs';
import { addLighting, createScene } from './core/scene.mjs';
import { bindViewport } from './core/viewport.mjs';
import { createHighlighter } from './interaction/highlight.mjs';
import { createSelectionService } from './interaction/selection.mjs';
import { createReservationSync } from './net/reservation-sync.mjs';
import { forgetGuest, openReservationSession } from './net/session.mjs';
import { createLook } from './render/look.mjs';
import { createBackendBadge } from './ui/backend-badge.mjs';
import { createLogoutButton } from './ui/logout.mjs';
import { createPreferencesPanel } from './ui/preferences.mjs';
import { createStatusFanout } from './ui/status-fanout.mjs';
import { createStatusPanel } from './ui/status-panel.mjs';
import { createWorldStatusPanel } from './ui/status-panel-3d.mjs';
import { createTableCard } from './ui/table-card.mjs';
import { toast } from './ui/toast.mjs';
import { buildRestaurant } from './world/restaurant.mjs';

const container = document.getElementById('app') ?? document.body;
const byId = (id) => document.getElementById(id) ?? document.body;

// ========== 1. RENDU ET SCÈNE ==========
const xrRenderer = createXRRenderer({ container });
const renderer = xrRenderer.getRenderer();
const { scene, camera } = createScene();
const lights = addLighting(scene);
const look = createLook({ renderer, scene, camera });

// ========== 2. RESTAURANT, VIE DU LIEU ET PANNEAUX ==========
const { restaurant, tablesGroup } = buildRestaurant();
scene.add(restaurant);

// Foule, portes, vapeur et poussière (compute WGSL), son spatial et musique.
const life = createLivingRestaurant({
  renderer,
  camera,
  restaurant,
  tablesGroup,
  hudContainer: byId('ambience'),
  onGreet: (who, text) => toast(`${who === 'doorman' ? 'Le portier' : 'L’hôtesse'} : « ${text} »`),
});

const worldPanel = createWorldStatusPanel({ position: [0, 2.55, -2.6], size: [3, 0.8] });
worldPanel.object3D.visible = false;
scene.add(worldPanel.object3D);
const statusPanel = createStatusFanout([
  createStatusPanel(document.getElementById(STATUS_ELEMENT_ID) ?? document.createElement('div')),
  worldPanel,
]);

// ========== 3. RÉSERVATIONS (session ouverte plus bas, sans bloquer le rendu) ==========
/** @type {ReturnType<typeof createReservationSync>|null} */
let reservations = null;

/** Réservation commune à l'écran, à l'essai de place, à la VR (gâchette) et à l'AR. */
async function reserveTable(table) {
  if (!reservations) return false;
  const result = await reservations.reserve(table);
  if (result.success) toast(`Table ${table.id} réservée — à tout à l'heure !`, { tone: 'success' });
  else toast(result.error, { tone: 'error' });
  preferences.refresh();
  return result.success;
}

const tableCard = createTableCard({
  container: byId('table-card'),
  onReserve: async (table) => {
    if (await reserveTable(table)) tableCard.open(table);
  },
  onTrySeat: (table) => visit.trySeat(table),
});

// ========== 4. ENTRÉES : table, porte ou sol sous le curseur ==========
const selection = createSelectionService({
  tablesGroup,
  statusPanel,
  onSelect: (table) => tableCard.open(table),
});
const highlighter = createHighlighter({ tablesGroup });
const preferences = createPreferencesPanel({
  container: byId('panel'),
  getTables: () => tablesGroup.children.map((child) => child.userData),
  onHighlight: (ids) => highlighter.highlight(ids),
});

// Visite à pied (seul mode hors casque), essai de place et clics : voir app/visit.mjs.
const visit = createVisit({
  renderer,
  camera,
  container,
  tablesGroup,
  life,
  reserveTable,
  pickTable: (ray) => {
    const table = selection.select(ray);
    if (table) preferences.refresh();
    return table;
  },
});

// Manettes, mains, téléportation, signe de la main et mode AR : voir app/xr-wiring.mjs.
const xr = createXRWiring({
  renderer,
  scene,
  camera,
  restaurant,
  tablesGroup,
  life,
  lights,
  statusPanel,
  worldPanel,
  reserveTable,
  openTable: (table) => tableCard.open(table),
});

const badge = createBackendBadge();
void xrRenderer.init().then((status) => {
  badge.update(renderer, status.reason);
  if (status.supported) void look.init();
});

registerServiceWorker();
// Point d'accroche des tests de bout en bout (tests/e2e) : jamais exposé sans ?debug.
if (new URLSearchParams(window.location.search).has('debug'))
  window.__rxr = { camera, visit, life, tablesGroup, renderer, tableCard };

// ========== 5. SESSION DE RÉSERVATION ==========
void openReservationSession({ authRoot: byId('auth-root') }).then(async ({ store, user }) => {
  createLogoutButton(document.body, user, store, () => forgetGuest());
  reservations = createReservationSync({
    store,
    tablesGroup,
    onStatusChange: (id, status) => {
      life.onStatusChange(id, status);
      xr.onStatusChange();
      preferences.refresh();
    },
  });
  await reservations.start();
  preferences.refresh();
});

// ========== 6. BOUCLE DE RENDU ==========
let lastTime = 0;
xrRenderer.setAnimationLoop((time = 0, frame = null) => {
  const delta = lastTime === 0 ? 0 : Math.min((time - lastTime) / 1000, 0.1);
  lastTime = time;

  visit.update(delta);

  worldPanel.update(camera);
  worldPanel.object3D.visible = renderer.xr.isPresenting && renderer.xr.getSession()?.mode !== 'immersive-ar';

  life.update(delta, time / 1000);
  xr.update(delta, frame);
  highlighter.update(delta);
  // Périphérique GPU perdu : la simulation et l'interface continuent, seul le rendu s'arrête.
  if (xrRenderer.isLost()) return badge.update(renderer, 'device-lost');
  badge.update(renderer);
  look.render();
});

bindViewport({ xrRenderer, camera, container });
