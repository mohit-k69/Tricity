import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ALL_SAMPLE_VEHICLES} from '../src/data/sampleVehicles.ts';
import {filterVehiclesByQuery} from '../src/utils/vehicleSearch.ts';

const names = (query: string) =>
  filterVehiclesByQuery(ALL_SAMPLE_VEHICLES, query).map((v) => v.name);

test('empty or whitespace query returns every vehicle', () => {
  assert.equal(names('').length, ALL_SAMPLE_VEHICLES.length);
  assert.equal(names('   ').length, ALL_SAMPLE_VEHICLES.length);
});

test('matches car name, case-insensitively', () => {
  assert.deepEqual(names('CRETA'), ['Hyundai Creta']);
});

test('matches city and area', () => {
  assert.ok(names('mohali').length > 0);
  assert.ok(names('mohali').every((n) => n.length > 0));
  assert.deepEqual(names('sector 17'), ['Tata Punch']);
});

test('all words must match (AND), in any order', () => {
  assert.deepEqual(names('diesel creta'), ['Hyundai Creta']);
  assert.deepEqual(names('creta petrol'), []);
});

test('no match returns empty list', () => {
  assert.deepEqual(names('lamborghini'), []);
});
