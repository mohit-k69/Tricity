import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {TestDriveNotification} from '../src/types/notification.ts';
import {
  describeNotification,
  formatRelativeTime,
  groupNotificationsByDay,
  notificationDetails,
  notificationMessage,
} from '../src/utils/notificationText.ts';

const base: TestDriveNotification = {
  id: 'n1',
  kind: 'booked',
  bookingId: '1a2b3c4d-0000-4000-8000-000000000000',
  vehicleName: 'Hyundai Creta',
  date: '2026-12-19',
  city: 'Chandigarh',
  customerName: 'Asha',
  createdAt: '2026-12-02T10:00:00Z',
  isRead: false,
};

test('describes each test-drive update in one short line', () => {
  assert.deepEqual(describeNotification(base), {
    title: 'Test drive booked',
    summary: 'Hyundai Creta · Sat, 19 Dec',
  });
  assert.equal(describeNotification({...base, kind: 'cancelled'}).title, 'Test drive cancelled');
  const moved = describeNotification({...base, kind: 'rescheduled', previousDate: '2026-12-18'});
  assert.equal(moved.title, 'Test drive rescheduled');
  assert.equal(moved.summary, 'Hyundai Creta · now Sat, 19 Dec');
  const newCity = describeNotification({...base, kind: 'rescheduled', previousCity: 'Mohali'});
  assert.equal(newCity.summary, 'Hyundai Creta · now in Chandigarh');
});

test('expanded details list the booking and what changed', () => {
  const details = notificationDetails({
    ...base,
    kind: 'rescheduled',
    previousDate: '2026-12-18',
    previousCity: 'Mohali',
  });
  assert.deepEqual(
    details.map((d) => d.label),
    ['Booking ID', 'Car', 'Date', 'Showroom', 'Booked for', 'Status'],
  );
  assert.equal(details[0]?.value, 'TD-1A2B3C4D');
  assert.match(details[2]?.previous ?? '', /18 Dec/);
  assert.equal(details[3]?.previous, 'Mohali');
  assert.equal(details[5]?.value, 'Confirmed');
  assert.equal(notificationDetails({...base, kind: 'cancelled'}).at(-1)?.value, 'Cancelled');
  assert.equal(
    notificationDetails({...base, customerName: undefined}).some((d) => d.label === 'Booked for'),
    false,
  );
  assert.equal(
    notificationMessage({...base, kind: 'rescheduled', previousDate: '2026-12-18'}),
    'Your test drive has moved to a new date.',
  );
});

const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();

test('groups notifications into Today, Yesterday and Earlier', () => {
  const now = new Date(2026, 11, 17, 15, 0);
  const groups = groupNotificationsByDay(
    [
      {...base, id: 'a', createdAt: at(17, 9)},
      {...base, id: 'b', createdAt: at(16, 23)},
      {...base, id: 'c', createdAt: at(10, 12)},
    ],
    now,
  );
  assert.deepEqual(
    groups.map((g) => [g.label, g.notifications.map((n) => n.id)]),
    [
      ['Today', ['a']],
      ['Yesterday', ['b']],
      ['Earlier', ['c']],
    ],
  );
  assert.deepEqual(groupNotificationsByDay([], now), []);
});

test('relative time', () => {
  const now = new Date('2026-12-02T12:00:00Z');
  assert.equal(formatRelativeTime('2026-12-02T11:59:30Z', now), 'Just now');
  assert.equal(formatRelativeTime('2026-12-02T11:15:00Z', now), '45m ago');
  assert.equal(formatRelativeTime('2026-12-02T09:00:00Z', now), '3h ago');
  assert.equal(formatRelativeTime('2026-11-30T12:00:00Z', now), '2d ago');
});
