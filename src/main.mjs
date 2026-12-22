/**
 * @file    src/main.mjs
 * @brief   Point d'entrée : assemble les modules, branche les interactions et démarre le rendu.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Composition uniquement : aucune logique métier ici, chaque bloc délègue à son module.
 */

import { createBooking } from './app/booking.mjs';
import { createLivingRestaurant } from './app/living-restaurant.mjs';
import { createPlanView } from './app/plan-view.mjs';
import { createVisit } from './app/visit.mjs';
import { createXRWiring } from './app/xr-wiring.mjs';
import { STATUS_ELEMENT_ID } from './config/constants.mjs';
import { registerServiceWorker } from './core/pwa.mjs';
import { createXRRenderer } from './core/renderer.mjs';
import { addLighting, createScene } from './core/scene.mjs';
import { bindViewport } from './core/viewport.mjs';
import { createHighlighter } from './interaction/highlight.mjs';
import { createSelectionService } from './interaction/selection.mjs';
import { createLook } from './render/look.mjs';
import { createBackendBadge } from './ui/backend-badge.mjs';
import { foldFilters } from './ui/declutter.mjs';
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
const look = createLook({ renderer, scene, camera, shadowLight: lights.daylight });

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

// ========== 3. RÉSERVATIONS (créneau, session et confirmation : voir app/booking.mjs) ==========
/** Réservation commune à l'écran, à l'essai de place, à la VR (gâchette) et à l'AR. */
const reserveTable = (table) => booking.reserve(table);

const tableCard = createTableCard({
  container: byId('table-card'),
  onReserve: async (table) => {
    if (await reserveTable(table)) tableCard.open(table);
  },
  onTrySeat: (table) => {
    plan.close();
    visit.trySeat(table);
  },
  describeBooking: (table) => booking.describeBooking(table),
  planDay: (table) => booking.planDay(table),
  // Une autre heure de la journée : toute la salle (et la lumière) passe à ce créneau-là.
  onPickTime: async (table, time) => {
    await booking.setSlot({ ...booking.slot(), time });
    const fresh = tablesGroup.children.find((child) => child.userData.id === table.id);
    if (fresh) tableCard.open(fresh.userData);
  },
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
foldFilters(preferences.element); // le créneau reste visible, les filtres se déplient au besoin

// Visite à pied, arrivée cinématique, visite guidée, essai de place et clics : voir app/visit.mjs.
const shared = { renderer, camera, tablesGroup, life, reserveTable };
const visit = createVisit({
  ...shared,
  container,
  toolbar: byId('ambience'),
  slot: () => booking.slot(),
  partySize: () => preferences.partySize(),
  openTable: (table) => tableCard.open(table),
  pickTable: (ray) => {
    const table = selection.select(ray);
    if (table) preferences.refresh();
    return table;
  },
});

// Manettes, mains, téléportation, signe de la main et mode AR : voir app/xr-wiring.mjs.
const xr = createXRWiring({
  ...shared,
  scene,
  restaurant,
  lights,
  statusPanel,
  worldPanel,
  openTable: (table) => tableCard.open(table),
});

// Plan de salle vu du dessus (bouton, touche P ou `?plan`) : statut de chaque table du créneau.
const plan = createPlanView({
  scene,
  camera,
  renderer,
  tablesGroup,
  toolbar: byId('ambience'),
  slot: () => booking.slot(),
  onOpenTable: (table) => tableCard.open(table),
});

// ========== 5. CRÉNEAU, SALLE DE CE MOMENT-LÀ, SESSION DE RÉSERVATION ==========
const booking = createBooking({
  scene,
  renderer,
  lights,
  setBloom: (value) => look.setBloom(value),
  tablesGroup,
  panel: byId('panel'),
  authRoot: byId('auth-root'),
  preferences,
  onStatusChange: (id, status) => {
    life.onStatusChange(id, status);
    xr.onStatusChange();
    plan.refresh();
  },
  onPlanChange: () => {
    tableCard.refresh();
    plan.refresh();
  },
});

const params = new URLSearchParams(window.location.search);
if (params.has('plan')) plan.open();

const badge = createBackendBadge();
void xrRenderer.init().then((status) => {
  badge.update(renderer, status.reason);
  if (!status.supported) return;
  xr.useBackend(xrRenderer.route() === 'webgpu');
  void look.init();
});

registerServiceWorker();
// Point d'accroche des tests de bout en bout (tests/e2e) : jamais exposé sans ?debug.
if (params.has('debug'))
  window.__rxr = { camera, visit, life, tablesGroup, renderer, tableCard, booking, plan, look };

// ========== 6. BOUCLE DE RENDU ==========
let lastTime = 0;
xrRenderer.setAnimationLoop((time = 0, frame = null) => {
  const delta = lastTime === 0 ? 0 : Math.min((time - lastTime) / 1000, 0.1);
  lastTime = time;

  if (plan.active()) plan.update();
  else visit.update(delta);

  worldPanel.update(camera);
  worldPanel.object3D.visible = renderer.xr.isPresenting && !xr.isAR();

  life.update(delta, time / 1000);
  booking.update(delta);
  xr.update(delta, frame);
  highlighter.update(delta);
  // Périphérique GPU perdu : la simulation et l'interface continuent, seul le rendu s'arrête.
  if (xrRenderer.isLost()) return badge.update(renderer, 'device-lost');
  badge.update(renderer);
  look.render();
});

bindViewport({ xrRenderer, camera, container });
