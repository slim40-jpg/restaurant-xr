/**
 * @file    tests/unit/audio-render.test.mjs
 * @brief   Son procédural (filtre, brouhaha, tintement) et bibliothèque WGSL de l'équipe.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Le signal synthétisé reste borné et reproductible ; chaque fonction WGSL est bien déclarée
 *          et ne dépend que de fonctions de la bibliothèque.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { bandpass, synthBabble, synthClink } from '../../src/audio/ambience.mjs';
import * as wgsl from '../../src/render/wgsl-library.mjs';

describe('audio procédural', () => {
  it('le passe-bande supprime la composante continue', () => {
    const dc = new Float32Array(4000).fill(1);
    const out = bandpass(dc, 8000, 400, 1);
    assert.ok(Math.abs(out.at(-1)) < 0.05, `résidu ${out.at(-1)}`);
  });
  it('le brouhaha est borné, non nul et propre à chaque table', () => {
    const a = synthBabble(8000, 1, 1);
    const b = synthBabble(8000, 1, 2);
    assert.equal(a.length, 8000);
    assert.ok(a.every((v) => v >= -1 && v <= 1));
    assert.ok(a.some((v) => Math.abs(v) > 0.01));
    assert.notDeepEqual(a.slice(0, 200), b.slice(0, 200));
    assert.deepEqual(a.slice(0, 200), synthBabble(8000, 1, 1).slice(0, 200));
  });
  it('le tintement décroît', () => {
    const clink = synthClink(8000, 3);
    const energy = (from, to) => clink.slice(from, to).reduce((s, v) => s + v * v, 0);
    assert.ok(energy(0, 400) > energy(clink.length - 400, clink.length));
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
