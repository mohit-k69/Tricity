import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  carFullName,
  carLocation,
  carMetaLine,
  carTitle,
  carYearTitle,
  formatEfficiency,
  formatPriceFull,
  formatPriceLakh,
  isValidPhone,
  orderingFor,
  pageCount,
  pageRange,
} from '../src/utils/carFormat.ts';

test('price in Indian lakh, with the full rupee amount for the hover title', () => {
  assert.equal(formatPriceLakh(1452000), '₹14.52 Lakh');
  assert.equal(formatPriceLakh(1500000), '₹15.00 Lakh');
  assert.equal(formatPriceLakh(689999), '₹6.90 Lakh');
  assert.equal(formatPriceFull(1452000), '₹14,52,000');
  assert.equal(formatPriceFull(12500000), '₹1,25,00,000');
  assert.equal(formatPriceLakh(null), '');
  assert.equal(formatPriceFull(undefined), '');
});

test('efficiency: EV range in km, CNG in km/kg, everything else in kmpl', () => {
  assert.equal(formatEfficiency({fuel_type: 'EV', ev_range_km: 452, mileage_kmpl: null}), '452 km');
  assert.equal(
    formatEfficiency({fuel_type: 'CNG', ev_range_km: null, mileage_kmpl: 26.5}),
    '26.5 km/kg',
  );
  assert.equal(
    formatEfficiency({fuel_type: 'Petrol', ev_range_km: null, mileage_kmpl: 17.4}),
    '17.4 kmpl',
  );
  assert.equal(
    formatEfficiency({fuel_type: 'Diesel', ev_range_km: null, mileage_kmpl: 21}),
    '21 kmpl',
  );
  assert.equal(
    formatEfficiency({fuel_type: 'Hybrid', ev_range_km: null, mileage_kmpl: 27.97}),
    '28 kmpl',
  );
  // EVs use range even when a kmpl figure is present; missing figures give null.
  assert.equal(formatEfficiency({fuel_type: 'EV', ev_range_km: null, mileage_kmpl: 15}), null);
  assert.equal(formatEfficiency({fuel_type: 'Petrol', ev_range_km: 300, mileage_kmpl: null}), null);
});

test('names', () => {
  const car = {make: 'Hyundai', model: 'Creta', variant: 'SX(O)', year: 2023};
  assert.equal(carTitle(car), 'Hyundai Creta');
  assert.equal(carFullName(car), '2023 Hyundai Creta SX(O)');
  assert.equal(carFullName({...car, variant: null}), '2023 Hyundai Creta');
});

test('pagination ranges are inclusive and zero-based', () => {
  assert.deepEqual(pageRange(0, 12), {from: 0, to: 11});
  assert.deepEqual(pageRange(2, 12), {from: 24, to: 35});
  assert.deepEqual(pageRange(-1, 12), {from: 0, to: 11});
  assert.equal(pageCount(50, 12), 5);
  assert.equal(pageCount(48, 12), 4);
  assert.equal(pageCount(0, 12), 1);
});

test('every sort ends with created_at desc then id, so pages are stable', () => {
  for (const sort of ['latest', 'price-asc', 'price-desc', 'year-desc'] as const) {
    const order = orderingFor(sort);
    assert.deepEqual(order.slice(-2), [
      {column: 'created_at', ascending: false},
      {column: 'id', ascending: true},
    ]);
  }
  assert.deepEqual(orderingFor('latest')[0], {column: 'created_at', ascending: false});
  assert.deepEqual(orderingFor('price-asc')[0], {column: 'price_inr', ascending: true});
  assert.deepEqual(orderingFor('price-desc')[0], {column: 'price_inr', ascending: false});
  assert.deepEqual(orderingFor('year-desc')[0], {column: 'year', ascending: false});
});

test('phone numbers', () => {
  assert.equal(isValidPhone('98765 43210'), true);
  assert.equal(isValidPhone('+91 98765-43210'), true);
  assert.equal(isValidPhone('9876543210'), true);
  assert.equal(isValidPhone('12345'), false);
  assert.equal(isValidPhone('98765abc10'), false);
  assert.equal(isValidPhone(''), false);
});

test('card metadata is one short line: year · fuel · transmission', () => {
  assert.equal(
    carMetaLine({year: 2023, fuel_type: 'Petrol', transmission: 'Automatic'}),
    '2023 · Petrol · Automatic',
  );
  assert.equal(carMetaLine({year: 2021, fuel_type: 'EV', transmission: ' '}), '2021 · EV');
});

test('location never repeats the city', () => {
  assert.equal(
    carLocation({sector_location: 'Sector 26', city: 'Chandigarh'}),
    'Sector 26, Chandigarh',
  );
  assert.equal(
    carLocation({sector_location: 'Sector 26, Chandigarh', city: 'Chandigarh'}),
    'Sector 26, Chandigarh',
  );
  assert.equal(
    carLocation({sector_location: 'Phase 7, mohali', city: 'Mohali'}),
    'Phase 7, mohali',
  );
  assert.equal(carLocation({sector_location: null, city: 'Panchkula'}), 'Panchkula');
  assert.equal(carLocation({sector_location: '  ', city: 'Panchkula'}), 'Panchkula');
});

test('car year title: year, make and model without the variant', () => {
  assert.equal(
    carYearTitle({year: 2025, make: 'Hyundai', model: 'Grand i10 Nios'}),
    '2025 Hyundai Grand i10 Nios',
  );
  assert.equal(carYearTitle({year: 0, make: 'Honda', model: 'Amaze'}), 'Honda Amaze');
});
