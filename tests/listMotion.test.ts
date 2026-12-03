import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CARD_STAGGER_MS, cardEnterDelay, MAX_CARD_DELAY_MS} from '../src/utils/listMotion.ts';

test('cards stagger by 45ms, top to bottom, capped at 300ms', () => {
  assert.equal(CARD_STAGGER_MS, 45);
  assert.equal(MAX_CARD_DELAY_MS, 300);
  assert.deepEqual([0, 1, 2, 3, 6].map(cardEnterDelay), [0, 45, 90, 135, 270]);
  assert.equal(cardEnterDelay(7), 300);
  assert.equal(cardEnterDelay(40), 300);
});

test('odd indexes never produce a negative or broken delay', () => {
  assert.equal(cardEnterDelay(-3), 0);
  assert.equal(cardEnterDelay(Number.NaN), 0);
  assert.equal(cardEnterDelay(2.7), 90);
});
