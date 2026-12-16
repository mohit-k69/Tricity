import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  clampHeadingLevel,
  DEFAULT_AGENT_NAME,
  resolveAgentName,
  uniqueKeys,
} from '../src/utils/rizzWelcome.ts';

test('agent name: blank or missing falls back to Rizz, others are trimmed', () => {
  assert.equal(DEFAULT_AGENT_NAME, 'Rizz');
  assert.equal(resolveAgentName(undefined), 'Rizz');
  assert.equal(resolveAgentName(null), 'Rizz');
  assert.equal(resolveAgentName(''), 'Rizz');
  assert.equal(resolveAgentName('   '), 'Rizz');
  assert.equal(resolveAgentName('  Tia '), 'Tia');
});

test('heading level is clamped to 1-6', () => {
  assert.equal(clampHeadingLevel(1), 1);
  assert.equal(clampHeadingLevel(3), 3);
  assert.equal(clampHeadingLevel(0), 1);
  assert.equal(clampHeadingLevel(9), 6);
  assert.equal(clampHeadingLevel(2.6), 3);
  assert.equal(clampHeadingLevel(Number.NaN), 1);
  assert.equal(clampHeadingLevel(Number.POSITIVE_INFINITY), 1);
});

test('keys stay unique when option ids repeat', () => {
  assert.deepEqual(uniqueKeys(['a', 'b']), ['a', 'b']);
  assert.deepEqual(uniqueKeys(['a', 'a', 'a']), ['a', 'a-1', 'a-2']);
  // A generated key can't clash with a real id later in the list.
  const keys = uniqueKeys(['a', 'a', 'a-1']);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(uniqueKeys([]), []);
});
