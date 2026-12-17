import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Booking} from '../src/types/booking.ts';
import {
  addNotification,
  bookingChangeKind,
  createBookingNotification,
  markNotificationsRead,
  MAX_NOTIFICATIONS,
  notificationStorageKey,
  parseStoredNotifications,
} from '../src/utils/bookingNotifications.ts';

const booking: Booking = {
  booking_id: 'b1',
  user_id: 'u1',
  car_id: 'c1',
  preferred_date: '2026-12-19',
  status: 'confirmed',
  created_at: '2026-12-17T10:00:00Z',
  customer_name: 'Asha',
  customer_phone: '9876543210',
  showroom_city: 'Chandigarh',
};

test('works out what an update did to a booking', () => {
  const cancelled = {...booking, status: 'cancelled' as const};
  assert.equal(bookingChangeKind(booking, cancelled, {status: 'cancelled'}), 'cancelled');
  assert.equal(bookingChangeKind(undefined, cancelled, {status: 'cancelled'}), 'cancelled');
  assert.equal(bookingChangeKind(cancelled, cancelled, {status: 'cancelled'}), null);

  const moved = {...booking, preferred_date: '2026-12-21'};
  assert.equal(bookingChangeKind(booking, moved, {preferred_date: '2026-12-21'}), 'rescheduled');
  assert.equal(
    bookingChangeKind(booking, {...booking, showroom_city: 'Mohali'}, {showroom_city: 'Mohali'}),
    'rescheduled',
  );
  assert.equal(bookingChangeKind(undefined, moved, {preferred_date: '2026-12-21'}), 'rescheduled');
  // Same date and city picked again: nothing changed.
  assert.equal(bookingChangeKind(booking, booking, {preferred_date: '2026-12-19'}), null);
});

test('builds a notification that keeps what changed', () => {
  const now = new Date('2026-12-17T10:30:00Z');
  const moved = {...booking, preferred_date: '2026-12-21'};
  const n = createBookingNotification({
    id: 'n1',
    kind: 'rescheduled',
    booking: moved,
    previous: booking,
    vehicleName: 'Hyundai Creta',
    now,
  });
  assert.deepEqual(n, {
    id: 'n1',
    kind: 'rescheduled',
    bookingId: 'b1',
    vehicleName: 'Hyundai Creta',
    date: '2026-12-21',
    city: 'Chandigarh',
    previousDate: '2026-12-19',
    customerName: 'Asha',
    createdAt: '2026-12-17T10:30:00.000Z',
    isRead: false,
  });
  const booked = createBookingNotification({
    id: 'n2',
    kind: 'booked',
    booking,
    vehicleName: 'Hyundai Creta',
    now,
  });
  assert.equal(booked.previousDate, undefined);
  assert.equal(booked.previousCity, undefined);
});

const make = (id: string) =>
  createBookingNotification({id, kind: 'booked', booking, vehicleName: 'Car', now: new Date()});

test('keeps the newest notifications first, capped, and marks them read', () => {
  let list = addNotification([], make('a'));
  list = addNotification(list, make('b'));
  assert.deepEqual(
    list.map((n) => n.id),
    ['b', 'a'],
  );

  const one = markNotificationsRead(list, 'a');
  assert.deepEqual(
    one.map((n) => n.isRead),
    [false, true],
  );
  const all = markNotificationsRead(one);
  assert.ok(all.every((n) => n.isRead));
  // Nothing left to mark: the same list comes back, so nothing re-renders.
  assert.equal(markNotificationsRead(all), all);

  let full: ReturnType<typeof addNotification> = [];
  for (let i = 0; i < MAX_NOTIFICATIONS + 5; i += 1) full = addNotification(full, make(`n${i}`));
  assert.equal(full.length, MAX_NOTIFICATIONS);
  assert.equal(full[0]?.id, `n${MAX_NOTIFICATIONS + 4}`);
});

test('reads stored notifications safely, per user', () => {
  assert.notEqual(notificationStorageKey('u1'), notificationStorageKey('u2'));
  const good = createBookingNotification({
    id: 'n1',
    kind: 'cancelled',
    booking,
    vehicleName: 'Car',
    now: new Date(),
  });
  assert.deepEqual(parseStoredNotifications(JSON.stringify([good, {id: 'bad'}, null])), [good]);
  assert.deepEqual(parseStoredNotifications(null), []);
  assert.deepEqual(parseStoredNotifications('not json'), []);
  assert.deepEqual(parseStoredNotifications('{"id":"x"}'), []);
});
