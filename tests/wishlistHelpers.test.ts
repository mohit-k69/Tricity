import assert from 'node:assert/strict';
import {test} from 'node:test';
import {SAMPLE_VEHICLES_BY_ID} from '../src/data/sampleVehicles.ts';
import {
  WISHLIST_STORAGE_KEY,
  groupWishlistVehicles,
  readWishlistIdsFromStorage,
  resolveCategoryAfterRemoval,
  resolveSavedVehicles,
  toggleWishlistId,
} from '../src/utils/wishlistHelpers.ts';

const storageWith = (value: string | null) => ({getItem: () => value});

test('reading storage drops unknown, duplicate and non-string ids', () => {
  const raw = JSON.stringify(['chd-2', 'chd-2', 'gone-99', 42, ' chd-4 ']);
  assert.deepEqual(
    readWishlistIdsFromStorage(storageWith(raw), SAMPLE_VEHICLES_BY_ID),
    ['chd-2', 'chd-4'],
  );
});

test('reading corrupt or missing storage returns []', () => {
  assert.deepEqual(readWishlistIdsFromStorage(storageWith('{not json'), SAMPLE_VEHICLES_BY_ID), []);
  assert.deepEqual(readWishlistIdsFromStorage(storageWith(null), SAMPLE_VEHICLES_BY_ID), []);
  assert.deepEqual(readWishlistIdsFromStorage(null, SAMPLE_VEHICLES_BY_ID), []);
  assert.equal(WISHLIST_STORAGE_KEY, 'rizz-ai-wishlist-ids-v1');
});

test('toggle adds, removes, and ignores unknown ids', () => {
  const added = toggleWishlistId([], 'chd-1', SAMPLE_VEHICLES_BY_ID);
  assert.deepEqual(added, ['chd-1']);
  assert.deepEqual(toggleWishlistId(added, 'chd-1', SAMPLE_VEHICLES_BY_ID), []);
  assert.deepEqual(toggleWishlistId(added, 'nope', SAMPLE_VEHICLES_BY_ID), ['chd-1']);
});

test('grouping counts by category', () => {
  const saved = resolveSavedVehicles(['chd-1', 'chd-2', 'chd-4', 'chd-5'], SAMPLE_VEHICLES_BY_ID);
  const {counts} = groupWishlistVehicles(saved);
  assert.deepEqual(counts, {All: 4, SUV: 2, Sedan: 1, City: 1});
});

test('category falls back to All when its last car is removed', () => {
  const onlySuv = resolveSavedVehicles(['chd-1'], SAMPLE_VEHICLES_BY_ID); // City car
  assert.equal(resolveCategoryAfterRemoval('SUV', onlySuv), 'All');
  assert.equal(resolveCategoryAfterRemoval('City', onlySuv), 'City');
});
