import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  dbDateAfter,
  fromDbDate,
  isDbDate,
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
    () => validateNewBooking({...valid, showroom_city: 'Delhi' as any}),
    /showroom city/,
  );
  assert.throws(() => validateNewBooking({...valid, preferred_date: '2026-13-01'}), /valid date/);
  assert.throws(() => validateNewBooking({...valid, customer_name: '  '}), /name/);
  assert.throws(() => validateNewBooking({...valid, customer_phone: ''}), /phone/);
  assert.throws(() => validateNewBooking({...valid, car_id: ''}), /car/);
});

test('updates keep only editable fields and reject bad values', () => {
  const sneaky = {status: 'cancelled', user_id: 'someone-else'} as any;
  assert.deepEqual(validateBookingUpdates(sneaky), {status: 'cancelled'});
  assert.deepEqual(
    validateBookingUpdates({preferred_date: '2026-12-21', showroom_city: 'Panchkula'}),
    {
      preferred_date: '2026-12-21',
      showroom_city: 'Panchkula',
    },
  );
  assert.throws(() => validateBookingUpdates({status: 'done' as any}), /status/);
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
