import assert from 'node:assert/strict';
import {test} from 'node:test';
import {approach, fibonacciSphere, mixRgb, phaseMotion} from '../src/utils/voiceOrb.ts';

test('sphere points sit on the unit sphere, top to bottom', () => {
  const points = fibonacciSphere(500);
  assert.equal(points.length, 1500);
  for (let i = 0; i < 500; i += 1) {
    const length = Math.hypot(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]);
    assert.ok(Math.abs(length - 1) < 1e-5);
  }
  assert.ok(Math.abs(points[1] - 1) < 1e-6);
  assert.ok(Math.abs(points[1499 - 1] + 1) < 1e-6);
  assert.equal(fibonacciSphere(1).length, 3);
});

test('approach is smooth and the same at any frame rate', () => {
  let at60 = 0;
  for (let i = 0; i < 60; i += 1) at60 = approach(at60, 1, 4, 1 / 60);
  let at120 = 0;
  for (let i = 0; i < 120; i += 1) at120 = approach(at120, 1, 4, 1 / 120);
  assert.ok(Math.abs(at60 - at120) < 1e-9);
  assert.ok(at60 > 0.98 && at60 < 1);
  assert.equal(approach(0.5, 0.5, 10, 1), 0.5);
});

test('colours mix from one to the other', () => {
  assert.deepEqual(mixRgb([0, 0, 0], [200, 100, 50], 0), [0, 0, 0]);
  assert.deepEqual(mixRgb([0, 0, 0], [200, 100, 50], 0.5), [100, 50, 25]);
  assert.deepEqual(mixRgb([0, 0, 0], [200, 100, 50], 1), [200, 100, 50]);
});

test('the sphere follows the voice while listening and Rizz while speaking', () => {
  const quiet = phaseMotion('listening', 0, 0, 0);
  const loud = phaseMotion('listening', 0, 1, 0);
  assert.ok(loud.energy > quiet.energy + 0.5);
  assert.ok(loud.spin > quiet.spin);
  assert.ok(phaseMotion('speaking', 0, 0, 1).energy > phaseMotion('speaking', 0, 0, 0).energy);
  assert.ok(phaseMotion('thinking', 0, 0, 0).spin > phaseMotion('idle', 0, 0, 0).spin);
  for (const phase of ['idle', 'listening', 'thinking', 'speaking'] as const) {
    for (const time of [0, 0.4, 1.7, 9]) {
      const {energy} = phaseMotion(phase, time, 1, 1);
      assert.ok(energy >= 0 && energy <= 1, `${phase} at ${time}: ${energy}`);
    }
  }
});
