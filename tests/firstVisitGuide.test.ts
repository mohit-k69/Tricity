import assert from 'node:assert/strict';
import {test} from 'node:test';
import {isFirstVisit, markGuideSeen, RIZZ_GUIDE_SEEN_KEY} from '../src/utils/firstVisitGuide.ts';

const memoryStorage = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
};

test('a brand-new visitor sees the guide once', () => {
  const storage = memoryStorage();
  assert.equal(isFirstVisit(storage), true);
  markGuideSeen(storage);
  assert.equal(isFirstVisit(storage), false);
  assert.ok(storage.getItem(RIZZ_GUIDE_SEEN_KEY));
});

test('existing users never see it', () => {
  assert.equal(isFirstVisit(memoryStorage({'tricity-auth-session-v1': 'a@b.co'})), false);
  assert.equal(isFirstVisit(memoryStorage({'tricity-auth-accounts-v1': '{}'})), false);
  assert.equal(isFirstVisit(memoryStorage({'rizz-ai-wishlist-ids-v1': '[]'})), false);
});

test('blocked storage is treated as a first visit and never throws', () => {
  assert.equal(isFirstVisit(null), true);
  const throwing = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(isFirstVisit(throwing), true);
  assert.doesNotThrow(() => markGuideSeen(throwing));
});
