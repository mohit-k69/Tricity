import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {BookingStatus, BookingUpdates, ShowroomCity} from '../src/types/booking.ts';
import {
  bookableDateRange,
  dbDateAfter,
  daysUntilLabel,
  formatBookingDate,
  fromDbDate,
  isDbDate,
  isShowroomCity,
  MAX_DAYS_AHEAD,
  preferredDateProblem,
  toDbDate,
  validateBookingUpdates,
  validateNewBooking,
} from '../src/utils/bookingRules.ts';

const valid = {
  car_id: ' CAR-001 ',
  preferred_date: '2026-12-20',
  customer_name: '  Asha   Verma ',
  customer_phone: ' 98765 43210 ',
  showroom_city: 'Mohali',
} as const;

test('dates are real calendar days in YYYY-MM-DD', () => {
  assert.equal(isDbDate('2026-12-20'), true);
  assert.equal(isDbDate('2028-02-29'), true);
  assert.equal(isDbDate('2026-02-30'), false);
  assert.equal(isDbDate('20-12-2026'), false);
  assert.equal(isDbDate(''), false);
});

test('toDbDate uses the local calendar day, not UTC', () => {
  assert.equal(toDbDate(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(toDbDate(new Date(2026, 11, 20, 0, 1)), '2026-12-20');
});

test('new bookings are cleaned and checked', () => {
  assert.deepEqual(validateNewBooking(valid), {
    car_id: 'CAR-001',
    preferred_date: '2026-12-20',
    customer_name: 'Asha Verma',
    customer_phone: '98765 43210',
    showroom_city: 'Mohali',
  });
  assert.throws(
    () => validateNewBooking({...valid, showroom_city: 'Delhi' as ShowroomCity}),
    /showroom city/,
  );
  assert.throws(() => validateNewBooking({...valid, preferred_date: '2026-13-01'}), /valid date/);
  assert.throws(() => validateNewBooking({...valid, customer_name: '  '}), /name/);
  // The phone number is optional: the form no longer asks for it.
  assert.equal(validateNewBooking({...valid, customer_phone: ''}).customer_phone, '');
  assert.throws(() => validateNewBooking({...valid, car_id: ''}), /car/);
});

test('updates keep only editable fields and reject bad values', () => {
  const sneaky = {status: 'cancelled', user_id: 'someone-else'} as BookingUpdates;
  assert.deepEqual(validateBookingUpdates(sneaky), {status: 'cancelled'});
  assert.deepEqual(
    validateBookingUpdates({preferred_date: '2026-12-21', showroom_city: 'Panchkula'}),
    {
      preferred_date: '2026-12-21',
      showroom_city: 'Panchkula',
    },
  );
  assert.throws(() => validateBookingUpdates({status: 'done' as BookingStatus}), /status/);
  assert.throws(() => validateBookingUpdates({}), /Nothing/);
});

test('fromDbDate reads YYYY-MM-DD as a local day; dbDateAfter counts local days', () => {
  const date = fromDbDate('2026-12-20')!;
  assert.equal(date.getFullYear(), 2026);
  assert.equal(date.getMonth(), 11);
  assert.equal(date.getDate(), 20);
  assert.equal(fromDbDate('2026-02-30'), null);
  assert.equal(fromDbDate(''), null);
  assert.equal(dbDateAfter(new Date(2026, 11, 31, 23, 30), 1), '2027-01-01');
  assert.equal(dbDateAfter(new Date(2026, 1, 27), 2), '2026-03-01');
});

test('a test drive can be booked from today up to 60 days ahead', () => {
  const today = new Date(2026, 11, 3); // 3 Dec 2026, local time
  assert.equal(MAX_DAYS_AHEAD, 60);
  assert.deepEqual(bookableDateRange(today), {min: '2026-12-03', max: '2027-02-01'});

  assert.equal(preferredDateProblem('2026-12-03', today), null);
  assert.equal(preferredDateProblem('2027-02-01', today), null);
  const problem = 'Choose a date between today and the next 60 days.';
  assert.equal(preferredDateProblem('2026-12-02', today), problem);
  assert.equal(preferredDateProblem('2027-02-02', today), problem);
  assert.equal(preferredDateProblem('', today), problem);
  assert.equal(preferredDateProblem('2026-02-30', today), problem);
});

test('booking dates read naturally, and showroom cities are the three cities', () => {
  // Browsers and Node differ on the comma before the year.
  assert.match(formatBookingDate('2026-12-20'), /^Sun, 20 Dec,? 2026$/);
  assert.equal(formatBookingDate('not a date'), 'not a date');
  assert.equal(isShowroomCity('Mohali'), true);
  assert.equal(isShowroomCity('Delhi'), false);
  assert.equal(isShowroomCity(undefined), false);
});

test('days-until label for booking cards', () => {
  const today = new Date(2026, 11, 16, 18, 30);
  assert.equal(daysUntilLabel('2026-12-16', today), 'Today');
  assert.equal(daysUntilLabel('2026-12-17', today), 'Tomorrow');
  assert.equal(daysUntilLabel('2026-12-24', today), 'In 8 days');
  assert.equal(daysUntilLabel('2027-01-05', today), 'In 20 days');
  assert.equal(daysUntilLabel('2026-12-15', today), null);
  assert.equal(daysUntilLabel('not a date', today), null);
});
