/**
 * @file    tests/unit/device-loss.test.mjs
 * @brief   Perte du périphérique WebGPU : signalée une fois, popErrorScope conforme à la spécification.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Faux GPUDevice : vérifie que seul un rejet survenu sur un périphérique perdu est neutralisé.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { watchDeviceLoss } from '../../src/core/device-loss.mjs';

/** Faux périphérique dont la perte est déclenchée à la demande. */
function fakeDevice(popError) {
  let lose;
  const lost = new Promise((resolve) => (lose = resolve));
  return { lost, lose, popErrorScope: () => Promise.reject(popError) };
}

test('perte du périphérique : raison transmise et popErrorScope résolu à null', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const device = fakeDevice(new Error('Instance dropped in popErrorScope'));
  const reasons = [];
  watchDeviceLoss(device, (reason) => reasons.push(reason));
  device.lose({ reason: 'destroyed', message: 'Device was destroyed.' });
  assert.equal(await device.popErrorScope(), null);
  assert.deepEqual(reasons, ['destroyed']);
});

test('périphérique vivant : une vraie erreur de popErrorScope reste visible', async () => {
  const device = fakeDevice(new Error('pile vide'));
  watchDeviceLoss(device, () => assert.fail('aucune perte attendue'));
  await assert.rejects(device.popErrorScope(), /pile vide/);
});

test('sans périphérique : aucun effet', () => {
  assert.doesNotThrow(() => watchDeviceLoss(undefined, () => {}));
});
