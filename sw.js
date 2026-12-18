/**
 * @file    sw.js
 * @brief   Service worker : pré-cache de la coque, repli hors-ligne et stratégies de récupération.
 * @author  Hazem Bellili — Intégration assets / UI / PWA
 * @date    2026-12-18 (liste générée ; créé le 2026-11-11)
 * @role    Rendre l'application installable et utilisable sans réseau (worker classique, non module).
 */

// Liste des fichiers et empreinte de leur contenu, générées par scripts/build-precache.mjs.
// Un changement de precache-manifest.js suffit à publier une nouvelle version du worker.
self.importScripts('./precache-manifest.js');

const VERSION = `restaurant-xr-${self.RXR_PRECACHE.version}`;
const THREE_VERSION = '0.187.0';
const CDN_PREFIX = `https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/`;

// Chemins relatifs : le pré-cache reste valide si l'application est servie depuis
// un sous-chemin (GitHub Pages, Netlify avec base path, etc.).
const PRECACHE_URLS = [
  ...self.RXR_PRECACHE.files,
  `${CDN_PREFIX}build/three.webgpu.js`,
  `${CDN_PREFIX}build/three.core.js`,
  `${CDN_PREFIX}build/three.tsl.js`,
  `${CDN_PREFIX}examples/jsm/controls/OrbitControls.js`,
  `${CDN_PREFIX}examples/jsm/utils/BufferGeometryUtils.js`,
  `${CDN_PREFIX}examples/jsm/webxr/ARButton.js`,
  `${CDN_PREFIX}examples/jsm/webxr/VRButton.js`,
  `${CDN_PREFIX}examples/jsm/webxr/XRControllerModelFactory.js`,
  `${CDN_PREFIX}examples/jsm/webxr/XRHandModelFactory.js`,
];

/**
 * Sert une navigation : le réseau d'abord, puis la coque en cache, puis la page hors-ligne.
 * Le réseau d'abord est indispensable ici, sinon une nouvelle version du HTML
 * n'atteindrait jamais un utilisateur déjà installé.
 * @param {Request} request Requête de navigation.
 * @returns {Promise<Response>} Réponse réseau, coque en cache, ou page de repli.
 */
async function networkFirst(request) {
  const cache = await self.caches.open(VERSION);

  try {
    const response = await self.fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const direct = await cache.match(request);
    if (direct) {
      return direct;
    }
    return (
      (await cache.match('./index.html')) || (await cache.match('./offline.html')) || self.Response.error()
    );
  }
}

/**
 * Sert un fichier local : la version en cache immédiatement, puis rafraîchit en arrière-plan.
 * @param {Request} request Requête de même origine.
 * @returns {Promise<Response>} Réponse en cache si disponible, sinon réponse réseau.
 */
async function staleWhileRevalidate(request) {
  const cache = await self.caches.open(VERSION);
  const cached = await cache.match(request);

  const network = self
    .fetch(request)
    .then((response) => {
      if (!response.ok) {
        return response;
      }
      return cache.put(request, response.clone()).then(() => response);
    })
    .catch(() => cached || self.Response.error());

  return cached || network;
}

/**
 * Sert un module CDN épinglé : le cache d'abord, car l'URL est immuable pour une version donnée.
 * @param {Request} request Requête vers le CDN Three.js.
 * @returns {Promise<Response>} Réponse en cache ou réponse réseau mise en cache.
 */
async function cacheFirst(request) {
  const cache = await self.caches.open(VERSION);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }

  const response = await self.fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('install', (event) => {
  // allSettled : un asset manquant (icône, module optionnel) ne doit pas annuler
  // l'installation, sinon l'application n'est jamais installable.
  event.waitUntil(
    self.caches
      .open(VERSION)
      .then((cache) => Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => name !== VERSION).map((name) => self.caches.delete(name)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Les écritures ne passent jamais par le cache : une réservation doit toujours
  // atteindre le réseau ou échouer explicitement.
  if (request.method !== 'GET') {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  if (request.url.startsWith(CDN_PREFIX)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.url.startsWith(self.location.origin)) {
    // Modules et pages : RESEAU D'ABORD. Un module JS servi depuis le cache une seule
    // fois de trop donne l'impression que le code n'a pas change. Les images et les
    // icones, elles, peuvent rester en stale-while-revalidate.
    const isCode =
      request.destination === 'script' || /\.(?:js|mjs|html)$/.test(new URL(request.url).pathname);
    event.respondWith(isCode ? networkFirst(request) : staleWhileRevalidate(request));
  }
});
