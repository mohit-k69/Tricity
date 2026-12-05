import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  AVAILABILITY_MESSAGES,
  createBookingService,
  toBookingError,
  type BookingClient,
} from '../src/services/bookingService.ts';
import {AuthError} from '../src/types/auth.ts';
import {BOOKING_COLUMNS, BookingError} from '../src/types/booking.ts';

type Call = [method: string, ...args: unknown[]];
type Result = {data: unknown; error: {code?: string; message?: string; status?: number} | null};

const USER_A = 'user-a';
const BOOKING = {
  booking_id: 'b-1',
  user_id: USER_A,
  car_id: 'CAR-CRETA',
  preferred_date: '2026-12-10',
  status: 'confirmed',
  created_at: '2026-12-01T10:00:00Z',
  customer_name: 'Asha',
  showroom_city: 'Mohali',
};

/**
 * A Supabase client whose session belongs to `userId` (or nobody), recording
 * every query-builder call and RPC, answering with `result`.
 */
function fakeClient(userId: string | null, result: Result = {data: [], error: null}) {
  const calls: Call[] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'insert', 'update', 'delete', 'eq', 'order']) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return builder;
    };
  }
  builder.single = async () => (calls.push(['single']), result);
  builder.maybeSingle = async () => (calls.push(['maybeSingle']), result);
  // The real query builder is awaited, so the fake must be "thenable" too.
  // oxlint-disable-next-line unicorn/no-thenable
  builder.then = (resolve: (value: Result) => unknown) => resolve(result);
  const client = {
    auth: {
      getSession: async () => ({
        data: {session: userId ? {user: {id: userId}, access_token: 'jwt'} : null},
        error: null,
      }),
    },
    from(table: string) {
      calls.push(['from', table]);
      return builder;
    },
    rpc: async (fn: string, args: unknown) => (calls.push(['rpc', fn, args]), result),
  } as unknown as BookingClient;
  return {client, calls, service: createBookingService(client)};
}

test('signed out: every booking operation is refused before any request is made', async () => {
  const {calls, service} = fakeClient(null);
  const attempts = [
    () => service.fetchMyBookings(),
    () => service.rescheduleBooking('b-1', {preferred_date: '2026-12-12', showroom_city: 'Mohali'}),
    () => service.cancelBooking('b-1'),
    () => service.deleteBooking('b-1'),
    () =>
      service.checkAvailability({
        carId: 'CAR-CRETA',
        preferredDate: '2026-12-12',
        showroomCity: 'Mohali',
      }),
    () =>
      service.createBooking({
        car_id: 'CAR-CRETA',
        preferred_date: '2026-12-12',
        customer_name: 'Asha',
        showroom_city: 'Mohali',
      }),
  ];
  for (const attempt of attempts) {
    await assert.rejects(
      attempt,
      (error) => error instanceof AuthError && error.code === 'not-signed-in',
    );
  }
  assert.deepEqual(calls, []);
});

test("bookings are fetched for the session's user only (RLS checks it again)", async () => {
  const {calls, service} = fakeClient(USER_A, {data: [BOOKING], error: null});
  assert.deepEqual(await service.fetchMyBookings(), [BOOKING]);
  assert.deepEqual(calls, [
    ['from', 'bookings'],
    ['select', BOOKING_COLUMNS],
    ['eq', 'user_id', USER_A],
    ['order', 'created_at', {ascending: false}],
  ]);
});

test('book: created for the session user without any phone number', async () => {
  const {calls, service} = fakeClient(USER_A, {data: BOOKING, error: null});
  await service.createBooking({
    car_id: 'CAR-CRETA',
    preferred_date: '2026-12-12',
    customer_name: 'Asha',
    showroom_city: 'Mohali',
  });
  assert.deepEqual(calls, [
    ['from', 'bookings'],
    [
      'insert',
      {
        car_id: 'CAR-CRETA',
        customer_name: 'Asha',
        preferred_date: '2026-12-12',
        showroom_city: 'Mohali',
        user_id: USER_A,
        status: 'confirmed',
      },
    ],
    ['select', BOOKING_COLUMNS],
    ['single'],
  ]);
  assert.ok(!JSON.stringify(calls).includes('phone'));
});

test('the app never reads the legacy phone column', () => {
  assert.ok(!BOOKING_COLUMNS.includes('phone'));
  assert.match(BOOKING_COLUMNS, /\buser_id\b/);
});

test('reschedule: only the date and showroom, only an own booking that is still confirmed', async () => {
  const {calls, service} = fakeClient(USER_A, {
    data: {...BOOKING, preferred_date: '2026-12-12', showroom_city: 'Panchkula'},
    error: null,
  });
  await service.rescheduleBooking('b-1', {
    preferred_date: '2026-12-12',
    showroom_city: 'Panchkula',
  });
  assert.deepEqual(calls, [
    ['from', 'bookings'],
    ['update', {preferred_date: '2026-12-12', showroom_city: 'Panchkula'}],
    ['eq', 'booking_id', 'b-1'],
    ['eq', 'user_id', USER_A],
    ['eq', 'status', 'confirmed'],
    ['select', BOOKING_COLUMNS],
    ['maybeSingle'],
  ]);
  await assert.rejects(
    () => service.rescheduleBooking('b-1', {preferred_date: '2026-02-30', showroom_city: 'Mohali'}),
    BookingError,
  );
});

test('cancel keeps the record (status cancelled) and needs a confirmed own booking', async () => {
  const {calls, service} = fakeClient(USER_A, {
    data: {...BOOKING, status: 'cancelled'},
    error: null,
  });
  await service.cancelBooking('b-1');
  assert.deepEqual(calls.slice(0, 6), [
    ['from', 'bookings'],
    ['update', {status: 'cancelled'}],
    ['eq', 'booking_id', 'b-1'],
    ['eq', 'user_id', USER_A],
    ['eq', 'status', 'confirmed'],
    ['select', BOOKING_COLUMNS],
  ]);
});

test("someone else's booking (or an already-cancelled one) changes nothing and says so", async () => {
  // RLS hides another user's row, so the update matches no row.
  const {service} = fakeClient(USER_A, {data: null, error: null});
  await assert.rejects(
    () => service.cancelBooking('someone-elses-booking'),
    (error) =>
      error instanceof BookingError && /couldn't find an active booking/.test(error.message),
  );
  await assert.rejects(
    () =>
      service.rescheduleBooking('someone-elses-booking', {
        preferred_date: '2026-12-12',
        showroom_city: 'Mohali',
      }),
    BookingError,
  );
});

test('availability is asked of the database, with the booking being moved', async () => {
  const {calls, service} = fakeClient(USER_A, {data: 'slot_taken', error: null});
  assert.equal(
    await service.checkAvailability({
      carId: 'CAR-CRETA',
      preferredDate: '2026-12-12',
      showroomCity: 'Mohali',
      bookingId: 'b-1',
    }),
    'slot_taken',
  );
  assert.deepEqual(calls, [
    [
      'rpc',
      'test_drive_availability',
      {p_car_id: 'CAR-CRETA', p_date: '2026-12-12', p_showroom_city: 'Mohali', p_booking_id: 'b-1'},
    ],
  ]);
  // Bad input is answered locally, without a request.
  const local = fakeClient(USER_A);
  assert.equal(
    await local.service.checkAvailability({
      carId: 'X',
      preferredDate: 'soon',
      showroomCity: 'Mohali',
    }),
    'out_of_range',
  );
  assert.equal(
    await local.service.checkAvailability({
      carId: 'X',
      preferredDate: '2026-12-12',
      showroomCity: 'Delhi',
    }),
    'invalid_showroom',
  );
  assert.deepEqual(local.calls, []);
  for (const message of Object.values(AVAILABILITY_MESSAGES)) assert.ok(message.length > 10);
});

test('database rule errors become messages the customer can act on', () => {
  const cases: [Result['error'], RegExp][] = [
    [{code: '23505'}, /already booked for this car/],
    [{code: 'TD001'}, /no longer available/],
    [{code: 'TD002'}, /next 60 days/],
    [{code: 'TD003'}, /already been cancelled or completed/],
    [{code: 'TD005'}, /5 upcoming test drives/],
    [{code: 'XX000', message: 'internal details'}, /Something went wrong/],
  ];
  for (const [error, message] of cases) {
    const mapped = toBookingError(error);
    assert.ok(mapped instanceof BookingError);
    assert.match(mapped.message, message);
    assert.ok(!mapped.message.includes('internal details'));
  }
  // An expired or invalid session asks the customer to sign in again.
  for (const error of [
    {code: 'PGRST301'},
    {code: '42501'},
    {message: 'JWT expired'},
    {status: 401},
  ]) {
    const mapped = toBookingError(error);
    assert.ok(mapped instanceof AuthError && mapped.code === 'not-signed-in');
  }
});
