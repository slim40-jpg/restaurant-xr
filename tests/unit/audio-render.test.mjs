/**
 * @file    tests/unit/audio-render.test.mjs
 * @brief   Son procédural (filtre, murmure de voix, tintement) et bibliothèque WGSL de l'équipe.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Le signal synthétisé reste borné et reproductible ; chaque fonction WGSL est bien déclarée
 *          et ne dépend que de fonctions de la bibliothèque.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { synthClink } from '../../src/audio/ambience.mjs';
import { bandpass } from '../../src/audio/sfx.mjs';
import { synthMurmur } from '../../src/audio/voices.mjs';
import * as wgsl from '../../src/render/wgsl-library.mjs';

describe('audio procédural', () => {
  it('le passe-bande supprime la composante continue', () => {
    const dc = new Float32Array(4000).fill(1);
    const out = bandpass(dc, 8000, 400, 1);
    assert.ok(Math.abs(out.at(-1)) < 0.05, `résidu ${out.at(-1)}`);
  });
  it('le murmure est borné, non nul, bouclable et propre à chaque table', () => {
    const a = synthMurmur(8000, 2, 1);
    const b = synthMurmur(8000, 2, 2);
    assert.equal(a.length, 2 * 8000);
    assert.ok(a.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.8 + 1e-6));
    assert.ok(a.some((v) => Math.abs(v) > 0.3));
    assert.notDeepEqual(a.slice(0, 2000), b.slice(0, 2000));
    assert.deepEqual(a.slice(0, 2000), synthMurmur(8000, 2, 1).slice(0, 2000));
  });
  it('le murmure est une voix lointaine, pas un souffle : énergie concentrée sous 3 kHz', () => {
    // Rugosité = énergie de la dérivée seconde / énergie : ≈ 6 pour un bruit blanc, ≪ 1 pour une voix douce.
    const voice = synthMurmur(16000, 2, 3);
    let rough = 0;
    let all = 0;
    for (let i = 2; i < voice.length; i += 1) {
      rough += (voice[i] - 2 * voice[i - 1] + voice[i - 2]) ** 2;
      all += voice[i] ** 2;
    }
    assert.ok(rough / all < 0.3, `rugosité ${rough / all}`);
  });
  it('le tintement décroît et ne replie aucun partiel au-delà de Nyquist', () => {
    const clink = synthClink(8000, 3);
    const energy = (from, to) => clink.slice(from, to).reduce((s, v) => s + v * v, 0);
    assert.ok(energy(0, 400) > energy(clink.length - 400, clink.length));
    assert.ok(Math.abs(clink[0]) < 1e-6, 'attaque sans clic');
    // À 8 kHz, seuls les partiels sous 3,6 kHz survivent : le signal reste lisse d'un échantillon à l'autre.
    let jumps = 0;
    for (let i = 1; i < clink.length; i += 1) jumps = Math.max(jumps, Math.abs(clink[i] - clink[i - 1]));
    assert.ok(jumps < 0.6, `saut ${jumps}`);
  });
});

describe('bibliothèque WGSL', () => {
  it('chaque export est une fonction WGSL au nom de son export', () => {
    const names = Object.keys(wgsl);
    assert.ok(names.length >= 5);
    for (const name of names) {
      assert.equal(wgsl[name].isNode, true, name);
      assert.match(wgsl[name].code, new RegExp(`fn\\s+${name}\\s*\\(`), name);
    }
  });
  it('toute fonction de la bibliothèque appelée est déclarée en dépendance (includes)', () => {
    for (const [name, node] of Object.entries(wgsl)) {
      const called = new Set(
        [...node.code.matchAll(/\b(rxr\w+)\s*\(/g)].map((m) => m[1]).filter((n) => n !== name)
      );
      const included = new Set(
        node.includes.map((dep) => Object.keys(wgsl).find((k) => wgsl[k].code === dep.code))
      );
      called.forEach((dep) => assert.ok(included.has(dep), `${name} appelle ${dep} sans l'inclure`));
    }
  });
});
