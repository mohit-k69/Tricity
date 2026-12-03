import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  CAR_SUMMARY_COLUMNS,
  createCarsService,
  type CarsClient,
} from '../src/services/carsService.ts';
import {CAR_COLUMNS, CarsError} from '../src/types/car.ts';

type Call = [method: string, ...args: unknown[]];
type Result = {data: unknown; error: {code?: string} | null; count?: number | null};

/** Records the query-builder chain and resolves with `result`. */
function fakeClient(result: Result) {
  const calls: Call[] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'order', 'range', 'in']) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return builder;
    };
  }
  // The real query builder is awaited, so the fake must be "thenable" too.
  // oxlint-disable-next-line unicorn/no-thenable
  builder.then = (resolve: (value: Result) => unknown) => resolve(result);
  const client = {
    from(table: string) {
      calls.push(['from', table]);
      return builder;
    },
  } as unknown as CarsClient;
  return {client, calls};
}

const FORBIDDEN = ['*', 'embedding', 'content_hash', 'owner_reviews'];

test('the browser only ever selects the allowed columns', () => {
  const columns = CAR_COLUMNS.split(',').map((column) => column.trim());
  assert.deepEqual(columns, [
    'id',
    'make',
    'model',
    'variant',
    'year',
    'price_inr',
    'fuel_type',
    'transmission',
    'body_type',
    'seating_capacity',
    'mileage_kmpl',
    'ev_range_km',
    'city',
    'sector_location',
    'stock_status',
    'color',
    'summary_description',
    'image_url',
    'created_at',
  ]);
  for (const select of [CAR_COLUMNS, CAR_SUMMARY_COLUMNS]) {
    const selected = select.split(',').map((column) => column.trim());
    for (const forbidden of FORBIDDEN)
      assert.ok(!selected.includes(forbidden), `${forbidden} selected`);
    for (const column of selected) assert.ok(columns.includes(column), `${column} not allowed`);
  }
});

test('a city page: exact count, server-side city filter, newest first, range', async () => {
  const {client, calls} = fakeClient({data: [{id: 'CAR-001'}], error: null, count: 50});
  const page = await createCarsService(client).fetchCars({city: 'Mohali', page: 1, pageSize: 12});
  assert.deepEqual(page, {cars: [{id: 'CAR-001'}], total: 50});
  assert.deepEqual(calls, [
    ['from', 'cars'],
    ['select', CAR_COLUMNS, {count: 'exact'}],
    ['eq', 'city', 'Mohali'],
    ['order', 'created_at', {ascending: false}],
    ['order', 'id', {ascending: true}],
    ['range', 12, 23],
  ]);
});

test('"All" adds no city filter; sorting by price keeps created_at as tie-break', async () => {
  const {client, calls} = fakeClient({data: [], error: null, count: 0});
  await createCarsService(client).fetchCars({
    city: 'All',
    page: 0,
    pageSize: 10,
    sort: 'price-asc',
  });
  assert.ok(!calls.some(([method]) => method === 'eq'));
  assert.deepEqual(
    calls.filter(([method]) => method === 'order'),
    [
      ['order', 'price_inr', {ascending: true}],
      ['order', 'created_at', {ascending: false}],
      ['order', 'id', {ascending: true}],
    ],
  );
});

test('errors become a CarsError; a page past the end is just empty', async () => {
  const failing = fakeClient({data: null, error: {code: '500'}, count: null});
  await assert.rejects(
    createCarsService(failing.client).fetchCars({city: 'All', page: 0, pageSize: 10}),
    CarsError,
  );
  const pastEnd = fakeClient({data: null, error: {code: 'PGRST103'}, count: 20});
  assert.deepEqual(
    await createCarsService(pastEnd.client).fetchCars({city: 'All', page: 5, pageSize: 10}),
    {cars: [], total: 20},
  );
});

test('car summaries for bookings: one query for unique ids, none for no ids', async () => {
  const {client, calls} = fakeClient({data: [{id: 'CAR-001', make: 'Tata'}], error: null});
  const service = createCarsService(client);
  const cars = await service.fetchCarSummaries(['CAR-001', 'CAR-001', '']);
  assert.equal(cars.get('CAR-001')?.make, 'Tata');
  assert.deepEqual(calls, [
    ['from', 'cars'],
    ['select', CAR_SUMMARY_COLUMNS],
    ['in', 'id', ['CAR-001']],
  ]);
  assert.equal((await service.fetchCarSummaries([])).size, 0);
});

test('cars by id (Rizz AI picks) read only CAR_COLUMNS', async () => {
  const {client, calls} = fakeClient({data: [{id: 'CAR-007', make: 'Kia'}], error: null});
  const cars = await createCarsService(client).fetchCarsByIds(['CAR-007', 'CAR-007']);
  assert.equal(cars.get('CAR-007')?.make, 'Kia');
  assert.deepEqual(calls, [
    ['from', 'cars'],
    ['select', CAR_COLUMNS],
    ['in', 'id', ['CAR-007']],
  ]);
});
