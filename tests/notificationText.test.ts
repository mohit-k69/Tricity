import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {TestDriveNotification} from '../src/types/notification.ts';
import {describeNotification, formatRelativeTime} from '../src/utils/notificationText.ts';

const base: TestDriveNotification = {
  id: 'n1',
  kind: 'booked',
  vehicleName: 'Hyundai Creta',
  location: 'Sector 22, Chandigarh',
  scheduledAt: '2026-12-14T05:30:00Z',
  createdAt: '2026-12-02T10:00:00Z',
  isRead: false,
};

test('describes each test-drive update', () => {
  assert.equal(describeNotification(base).title, 'Test drive booked');
  assert.match(describeNotification(base).body, /^Hyundai Creta · .+ · Sector 22, Chandigarh$/);
  assert.equal(describeNotification({...base, kind: 'cancelled'}).title, 'Test drive cancelled');
  const moved = describeNotification({
    ...base,
    kind: 'rescheduled',
    previousScheduledAt: '2026-12-13T05:30:00Z',
  });
  assert.equal(moved.title, 'Test drive rescheduled');
  assert.match(moved.body, /moved from .+ to .+/);
});

test('relative time', () => {
  const now = new Date('2026-12-02T12:00:00Z');
  assert.equal(formatRelativeTime('2026-12-02T11:59:30Z', now), 'Just now');
  assert.equal(formatRelativeTime('2026-12-02T11:15:00Z', now), '45m ago');
  assert.equal(formatRelativeTime('2026-12-02T09:00:00Z', now), '3h ago');
  assert.equal(formatRelativeTime('2026-11-30T12:00:00Z', now), '2d ago');
});
