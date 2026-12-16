import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Booking} from '../src/types/booking.ts';
import {
  bookingCarName,
  bookingReference,
  findByReference,
  manageBookingsQuestion,
  matchBooking,
  upcomingBookings,
} from '../src/utils/chatBooking.ts';

const booking = (id: string, extra: Partial<Booking> = {}): Booking => ({
  booking_id: id,
  user_id: 'u1',
  car_id: 'CAR-001',
  preferred_date: '2026-12-20',
  status: 'confirmed',
  created_at: '2026-12-01T00:00:00Z',
  customer_name: 'Asha',
  customer_phone: '9876543210',
  showroom_city: 'Mohali',
  ...extra,
});

const cars = new Map([
  ['CAR-001', {make: 'Honda', model: 'Amaze'}],
  ['CAR-002', {make: 'Hyundai', model: 'Creta'}],
]);

test('upcoming bookings: confirmed, from today on, soonest first', () => {
  const list = [
    booking('late', {preferred_date: '2026-12-30'}),
    booking('past', {preferred_date: '2026-12-01'}),
    booking('gone', {status: 'cancelled'}),
    booking('soon', {preferred_date: '2026-12-15'}),
  ];
  const result = upcomingBookings(list, new Date(2026, 11, 14));
  assert.deepEqual(
    result.map((b) => b.booking_id),
    ['soon', 'late'],
  );
  assert.equal(list[0].booking_id, 'late', 'the input is left as it was');
});

test('matching a booking: the only one, or a unique match on the hint', () => {
  const amaze = booking('a');
  const creta = booking('c', {car_id: 'CAR-002', showroom_city: 'Chandigarh'});
  assert.equal(matchBooking([amaze], cars, undefined), amaze);
  assert.equal(matchBooking([amaze, creta], cars, 'the Creta one'), creta);
  assert.equal(matchBooking([amaze, creta], cars, 'chandigarh'), creta);
  assert.equal(matchBooking([amaze, creta], cars, undefined), null);
  assert.equal(matchBooking([amaze, creta], cars, 'my test drive'), null);
  assert.equal(matchBooking([amaze, booking('b')], cars, 'amaze'), null, 'two matches: ask');
});

test('booking car name', () => {
  assert.equal(bookingCarName({make: 'Honda', model: 'Amaze'}), 'Honda Amaze');
  assert.equal(bookingCarName(undefined), 'your car');
});

test('Booking ID: a short TD- code from the booking id, found however it is typed', () => {
  const id = '1a2b3c4d-5e6f-7a8b-9c0d-112233445566';
  assert.equal(bookingReference(id), 'TD-1A2B3C4D');
  const list = [booking('9f9f9f9f-0000-0000-0000-000000000000'), booking(id)];
  for (const typed of ['TD-1A2B3C4D', 'td-1a2b3c4d', 'td 1a2b 3c4d', '1A2B3C4D']) {
    assert.equal(findByReference(list, typed)?.booking_id, id, typed);
  }
  assert.equal(findByReference(list, 'TD-00000000'), null);
  assert.equal(findByReference(list, 'TD-1A'), null, 'too short to be sure');
  assert.equal(findByReference(list, undefined), null);
});

test('the question under the booking cards fits one card or several', () => {
  assert.match(manageBookingsQuestion(1), /^The card above shows your current booking\./);
  assert.match(
    manageBookingsQuestion(1),
    /reschedule it, cancel it, or book another test drive\?$/,
  );
  assert.match(manageBookingsQuestion(2), /^The cards above show your current bookings\./);
  assert.match(
    manageBookingsQuestion(2),
    /reschedule or cancel one, or book another test drive\?$/,
  );
});
