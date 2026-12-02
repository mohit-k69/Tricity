import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ALL_SAMPLE_VEHICLES} from '../src/data/sampleVehicles.ts';
import type {VehicleListing} from '../src/types/vehicle.ts';
import {sortVehicles} from '../src/utils/sortVehicles.ts';
import {formatKm, formatKmCompact, formatOwners, priceInLakh} from '../src/utils/vehicleFormat.ts';

const car = (id: string, extra: Partial<VehicleListing>): VehicleListing => ({
  id,
  name: id,
  city: 'Mohali',
  area: 'Sector 70',
  fuel: 'Petrol',
  transmission: 'Manual',
  priceAmount: '₹5 L',
  ...extra,
});

test('price low->high and high->low', () => {
  const asc = sortVehicles(ALL_SAMPLE_VEHICLES, 'price-asc').map((v) => priceInLakh(v)!);
  assert.deepEqual(asc, [...asc].sort((a, b) => a - b));
  const desc = sortVehicles(ALL_SAMPLE_VEHICLES, 'price-desc').map((v) => priceInLakh(v)!);
  assert.deepEqual(desc, [...desc].sort((a, b) => b - a));
});

test('km lowest first, newest year first', () => {
  const km = sortVehicles(ALL_SAMPLE_VEHICLES, 'km-asc').map((v) => v.kmDriven!);
  assert.deepEqual(km, [...km].sort((a, b) => a - b));
  const years = sortVehicles(ALL_SAMPLE_VEHICLES, 'year-desc').map((v) => v.year!);
  assert.deepEqual(years, [...years].sort((a, b) => b - a));
});

test('recommended puts demand tags first and keeps inventory order otherwise', () => {
  const list = [car('a', {}), car('b', {demandTag: 'Most searched'}), car('c', {}), car('d', {demandTag: 'Most booked'})];
  assert.deepEqual(sortVehicles(list, 'recommended').map((v) => v.id), ['d', 'b', 'a', 'c']);
});

test('unknown values sort last in both directions; ties keep order; input untouched', () => {
  const list = [car('noPrice', {priceAmount: 'Price on request'}), car('x', {priceAmount: '₹7 L'}), car('y', {priceAmount: '₹7 L'}), car('z', {priceAmount: '₹3 L'})];
  assert.deepEqual(sortVehicles(list, 'price-asc').map((v) => v.id), ['z', 'x', 'y', 'noPrice']);
  assert.deepEqual(sortVehicles(list, 'price-desc').map((v) => v.id), ['x', 'y', 'z', 'noPrice']);
  assert.deepEqual(sortVehicles([car('a', {}), car('b', {kmDriven: 10})], 'km-asc').map((v) => v.id), ['b', 'a']);
  assert.equal(list[0].id, 'noPrice');
  assert.deepEqual(sortVehicles([], 'km-asc'), []);
});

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
});
