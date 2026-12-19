/**
 * @file    server.mjs
 * @brief   Serveur statique de développement, durci (traversée de chemin, en-têtes de sécurité).
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Sert l'application avec les bons MIME types et une politique de sécurité stricte.
 *          Importable par les tests (`createAppServer`) sans ouvrir de port.
 */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep, dirname } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));

/** Types MIME servis. `.mjs` doit être `text/javascript`, sinon le navigateur refuse le module. */
export const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.md': 'text/markdown; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
});

/**
 * Politique de sécurité du contenu. Les seules origines tierces autorisées sont le CDN
 * Three.js (modules épinglés), esm.sh (client Supabase) et l'API Supabase (REST + temps réel).
 * `unsafe-inline` reste nécessaire pour l'import map et les styles en ligne de `index.html`.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://esm.sh",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self' blob: https://cdn.jsdelivr.net https://esm.sh https://*.supabase.co wss://*.supabase.co",
  "worker-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

/** En-têtes ajoutés à chaque réponse. `xr-spatial-tracking` autorise WebXR sur l'origine. */
export const SECURITY_HEADERS = Object.freeze({
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'xr-spatial-tracking=(self), camera=(self), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
});

/** Fichiers jamais servis, même s'ils existent sur disque. */
const DENYLIST = [/^\.git(\/|$)/, /^node_modules(\/|$)/, /^\.env/, /(^|\/)secret/i, /\.pem$/];

/**
 * Résout l'URL demandée en chemin disque, ou `null` si elle sort de la racine ou est interdite.
 * @param {string} rawUrl URL brute de la requête (`/src/main.mjs?v=2`).
 * @param {string} [root=ROOT] Racine servie.
 * @returns {string|null} Chemin absolu sûr, ou `null`.
 */
export function resolveSafePath(rawUrl, root = ROOT) {
  let urlPath;
  try {
    urlPath = decodeURIComponent(String(rawUrl).split('?')[0].split('#')[0]);
  } catch {
    return null; // Encodage invalide (%E0%A4%A) : refus plutôt qu'exception.
  }
  if (urlPath.includes('\0')) return null;

  const relativePath = urlPath === '/' ? 'index.html' : urlPath.replace(/^[/\\]+/, '');
  const absolute = resolve(root, relativePath);
  const rootWithSep = root.endsWith(sep) ? root : root + sep;
  if (absolute !== root && !absolute.startsWith(rootWithSep)) return null;

  const posixRelative = absolute.slice(rootWithSep.length).split(sep).join('/');
  if (DENYLIST.some((rule) => rule.test(posixRelative))) return null;
  return absolute;
}

/**
 * Crée le serveur HTTP (sans l'écouter).
 * @param {{ root?: string, log?: boolean }} [options] Racine servie et journalisation.
 * @returns {import('node:http').Server} Serveur prêt à `listen()`.
 */
export function createAppServer({ root = ROOT, log = true } = {}) {
  return createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD', ...SECURITY_HEADERS });
      res.end();
      return;
    }

    let file = resolveSafePath(req.url ?? '/', root);
    if (file === null) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS });
      res.end('403 Forbidden');
      return;
    }

    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
      const body = await readFile(file);
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache',
        ...SECURITY_HEADERS,
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      // Le chemin disque n'est jamais renvoyé au client : il révélerait l'arborescence.
      if (log) console.warn('[serve] 404', req.url);
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS });
      res.end('404 Not Found');
    }
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT ?? 8000);
  createAppServer().listen(port, () => console.log(`Restaurant XR → http://localhost:${port}`));
}
