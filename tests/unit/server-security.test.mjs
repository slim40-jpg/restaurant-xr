/**
 * @file    tests/unit/server-security.test.mjs
 * @brief   Sécurité : serveur de développement durci, échappement HTML, pré-cache PWA cohérent.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Empêche le retour des failles corrigées : traversée de répertoire, fichiers secrets servis,
 *          XSS dans le panneau d'administration, service worker pré-cachant des fichiers disparus.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import { collectFiles } from '../../scripts/build-precache.mjs';
import { CONTENT_SECURITY_POLICY, createAppServer, resolveSafePath } from '../../server.mjs';
import { renderRow, statusClass } from '../../src/ui/admin-rows.mjs';
import { escapeHtml } from '../../src/ui/escape-html.mjs';

describe('resolveSafePath', () => {
  it('sert les fichiers du projet', () => {
    assert.ok(resolveSafePath('/src/main.mjs')?.endsWith('main.mjs'));
  });
  it('refuse la traversée et les fichiers sensibles', () => {
    for (const url of [
      '/../package.json',
      '/%2e%2e/%2e%2e/windows/win.ini',
      '/.git/config',
      '/node_modules/three/package.json',
      '/.env',
      '/secret.txt',
      '/certs/key.pem',
    ]) {
      assert.equal(resolveSafePath(url), null, url);
    }
  });
});

describe('serveur HTTP', () => {
  let server;
  let base;

  before(async () => {
    server = createAppServer({ log: false });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  it('envoie les en-têtes de sécurité et le bon type MIME', async () => {
    const res = await fetch(`${base}/src/main.mjs`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /javascript/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('content-security-policy'), CONTENT_SECURITY_POLICY);
  });
  it('refuse les écritures', async () => {
    assert.equal((await fetch(`${base}/`, { method: 'POST', body: 'x' })).status, 405);
  });
  it('ne révèle jamais un fichier secret ni un chemin disque', async () => {
    assert.equal((await fetch(`${base}/secret.txt`)).status, 403);
    const missing = await fetch(`${base}/nope.mjs`);
    assert.equal(missing.status, 404);
    assert.doesNotMatch(await missing.text(), /[A-Z]:\\|\/home\/|restaurant-xr/);
  });
});

describe('échappement HTML', () => {
  it('neutralise les cinq caractères significatifs', () => {
    assert.equal(
      escapeHtml(`<img src=x onerror="alert('x')">&`),
      '&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;'
    );
    assert.equal(escapeHtml(null), '');
  });
  it('une ligne d’administration ne peut pas injecter de balise', () => {
    const html = renderRow({
      created_at: '2026-12-01T19:00:00Z',
      table_id: 4,
      guest_name: '<script>x()</script>',
      status: 'confirmed',
    });
    assert.doesNotMatch(html, /<script>/);
    assert.match(html, /status-reserved/);
    assert.equal(statusClass('occupied'), 'occupied');
    assert.equal(statusClass('cancelled'), 'free');
  });
});

describe('pré-cache PWA', () => {
  it('liste des fichiers qui existent, dont la coque et le point d’entrée', () => {
    const files = collectFiles();
    for (const required of [
      'index.html',
      'offline.html',
      'manifest.webmanifest',
      'src/main.mjs',
      'styles/app.css',
    ]) {
      assert.ok(files.includes(required), required);
    }
    files.forEach((file) => assert.ok(existsSync(file), `${file} n'existe pas`));
  });
});
