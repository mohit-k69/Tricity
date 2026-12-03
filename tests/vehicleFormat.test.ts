import assert from 'node:assert/strict';
import {test} from 'node:test';
import {formatKm, formatKmCompact, formatOwners, priceInLakh} from '../src/utils/vehicleFormat.ts';

// Formatting for the Rizz AI sample rows (the Explore inventory uses carFormat).
test('formatting', () => {
  assert.equal(formatKm(32400), '32,400 km');
  assert.equal(formatKm(125000), '1,25,000 km');
  assert.equal(formatKm(undefined), null);
  assert.equal(formatKmCompact(850), '850 km');
  assert.equal(formatKmCompact(32400), '32k km');
  assert.equal(formatKmCompact(120000), '1.2L km');
  assert.equal(formatOwners(1), '1st owner');
  assert.equal(formatOwners(2), '2nd owner');
  assert.equal(formatOwners(3), '3rd owner');
  assert.equal(formatOwners(4), '4th owner');
  assert.equal(formatOwners(0), null);
  assert.equal(priceInLakh({priceAmount: '₹12.45 L'}), 12.45);
  assert.equal(priceInLakh({priceAmount: 'Price on request'}), null);
});
