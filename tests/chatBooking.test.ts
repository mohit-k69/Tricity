import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Booking} from '../src/types/booking.ts';
import type {ChatMessage} from '../src/types/chat.ts';
import {dbDateAfter, formatBookingDate} from '../src/utils/bookingRules.ts';
import {
  activeBookingPanelId,
  bookingCarName,
  bookingPanelText,
  bookingsFor,
  matchBookingHint,
  rescheduleStart,
  withBookingPanel,
  type BookingCar,
} from '../src/utils/chatBooking.ts';

const TODAY = new Date(2026, 11, 3); // 3 Dec 2026, local
const day = (n: number) => dbDateAfter(TODAY, n);

const booking = (
  id: string,
  carId: string,
  offset: number,
  extra: Partial<Booking> = {},
): Booking => ({
  booking_id: id,
  user_id: 'user-a',
  car_id: carId,
  preferred_date: day(offset),
  status: 'confirmed',
  created_at: '2026-12-01T10:00:00Z',
  customer_name: 'Asha',
  customer_phone: '9876543210',
  showroom_city: 'Mohali',
  ...extra,
});

const CARS = new Map<string, BookingCar>([
  ['CRETA', {id: 'CRETA', make: 'Hyundai', model: 'Creta', variant: 'SX'}],
  ['CITY', {id: 'CITY', make: 'Honda', model: 'City'}],
  ['NEXON', {id: 'NEXON', make: 'Tata', model: 'Nexon EV'}],
]);

const creta = booking('b-creta', 'CRETA', 3);
const city = booking('b-city', 'CITY', 8, {showroom_city: 'Chandigarh'});
const old = booking('b-old', 'NEXON', -5, {status: 'completed'});
const cancelled = booking('b-cancelled', 'CITY', 2, {status: 'cancelled'});

test('reschedule / cancel offer only confirmed bookings, soonest first', () => {
  assert.deepEqual(
    bookingsFor('reschedule', [city, old, creta, cancelled], TODAY).map((b) => b.booking_id),
    ['b-creta', 'b-city'],
  );
  assert.deepEqual(bookingsFor('cancel', [old, cancelled], TODAY), []);
});

test('view lists upcoming confirmed bookings first, then the rest newest first', () => {
  assert.deepEqual(
    bookingsFor('view', [old, city, cancelled, creta], TODAY).map((b) => b.booking_id),
    ['b-creta', 'b-city', 'b-cancelled', 'b-old'],
  );
});

test('a hint picks a booking only when exactly one matches', () => {
  const both = [creta, city];
  assert.equal(matchBookingHint(both, CARS, 'the Creta')?.booking_id, 'b-creta');
  assert.equal(matchBookingHint(both, CARS, 'honda city one')?.booking_id, 'b-city');
  assert.equal(matchBookingHint(both, CARS, 'Chandigarh')?.booking_id, 'b-city');
  const weekday = new Date(2026, 11, 6).toLocaleDateString('en-IN', {weekday: 'long'});
  assert.equal(matchBookingHint(both, CARS, `${weekday}'s`)?.booking_id, 'b-creta');
  // Ambiguous or unknown: ask the customer instead.
  const twoCretas = [creta, booking('b-creta-2', 'CRETA', 10)];
  assert.equal(matchBookingHint(twoCretas, CARS, 'Creta'), null);
  assert.equal(matchBookingHint(both, CARS, 'the Fortuner'), null);
  assert.equal(matchBookingHint(both, CARS, 'my test drive'), null);
  assert.equal(matchBookingHint(both, CARS, undefined), null);
});

test("reschedule starts from the customer's own date when bookable, else the current booking", () => {
  assert.deepEqual(
    rescheduleStart(creta, {preferredDate: day(9), showroomCity: 'Panchkula'}, TODAY),
    {
      date: day(9),
      city: 'Panchkula',
      fromCustomer: true,
    },
  );
  assert.deepEqual(rescheduleStart(creta, {preferredDate: day(-1)}, TODAY), {
    date: creta.preferred_date,
    city: 'Mohali',
    fromCustomer: false,
  });
  // A booking whose day has passed starts from tomorrow.
  assert.equal(rescheduleStart(booking('b', 'CRETA', -2), {}, TODAY).date, day(1));
});

test('confirmation wording names the car, both dates and both showrooms', () => {
  const name = bookingCarName(creta, CARS.get('CRETA'));
  assert.equal(name, 'Hyundai Creta');
  assert.equal(bookingCarName(booking('x', 'GONE', 1), undefined), 'Car GONE');
  assert.equal(
    bookingPanelText.rescheduleQuestion(name, creta, day(9), 'Panchkula'),
    `Move your Hyundai Creta test drive from ${formatBookingDate(day(3))} at the Mohali showroom to ${formatBookingDate(day(9))} at the Panchkula showroom?`,
  );
  assert.match(
    bookingPanelText.cancelQuestion(name, creta),
    /^Cancel your Hyundai Creta test drive on /,
  );
  assert.match(bookingPanelText.rescheduled(name, day(9), 'Panchkula'), /^Done\. /);
});

test('only the newest panel is live; a follow-up keeps the booking already picked', () => {
  let messages: ChatMessage[] = [
    {id: 'u1', role: 'user', text: 'I want to reschedule my test drive'},
  ];
  messages = withBookingPanel(messages, {id: 'p1', intent: {type: 'reschedule'}});
  assert.equal(activeBookingPanelId(messages), 'p1');
  messages = messages.map((m) =>
    m.id === 'p1' && m.role === 'booking' ? {...m, selectedBookingId: 'b-city'} : m,
  );

  // "Make it Saturday in Panchkula" → a new panel with the same booking.
  messages = withBookingPanel(messages, {
    id: 'p2',
    intent: {type: 'reschedule', preferredDate: day(3), showroomCity: 'Panchkula'},
  });
  const panels = messages.filter((m) => m.role === 'booking');
  assert.deepEqual(
    panels.map((m) => [m.id, m.status, m.selectedBookingId]),
    [
      ['p1', 'closed', 'b-city'],
      ['p2', 'open', 'b-city'],
    ],
  );
  assert.equal(activeBookingPanelId(messages), 'p2');

  // A hint for another booking starts fresh; a finished panel is not live.
  messages = withBookingPanel(messages, {id: 'p3', intent: {type: 'cancel', bookingHint: 'Creta'}});
  const p3 = messages.find((m) => m.id === 'p3');
  assert.ok(p3?.role === 'booking' && p3.selectedBookingId === undefined);
  messages = messages.map((m) =>
    m.id === 'p3' && m.role === 'booking' ? {...m, status: 'done' as const} : m,
  );
  assert.equal(activeBookingPanelId(messages), null);
});
