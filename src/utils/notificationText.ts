import type {TestDriveNotification} from '../types/notification';

const SLOT_FORMAT = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

export function formatSlot(isoDate: string): string {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? 'a new time' : SLOT_FORMAT.format(date);
}

/** "2h ago", "3d ago", or a date for anything older than a week. */
export function formatRelativeTime(isoDate: string, now: Date = new Date()): string {
  const then = new Date(isoDate);
  const seconds = Math.round((now.getTime() - then.getTime()) / 1000);
  if (Number.isNaN(seconds)) return '';
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Intl.DateTimeFormat('en-IN', {day: 'numeric', month: 'short'}).format(then);
}

export function describeNotification(notification: TestDriveNotification): {
  title: string;
  body: string;
} {
  const {vehicleName, location, scheduledAt, previousScheduledAt} = notification;
  switch (notification.kind) {
    case 'booked':
      return {
        title: 'Test drive booked',
        body: `${vehicleName} · ${formatSlot(scheduledAt)} · ${location}`,
      };
    case 'rescheduled':
      return {
        title: 'Test drive rescheduled',
        body: previousScheduledAt
          ? `${vehicleName} moved from ${formatSlot(previousScheduledAt)} to ${formatSlot(scheduledAt)} · ${location}`
          : `${vehicleName} · now ${formatSlot(scheduledAt)} · ${location}`,
      };
    case 'cancelled':
      return {
        title: 'Test drive cancelled',
        body: `${vehicleName} · ${formatSlot(scheduledAt)} · ${location}`,
      };
  }
}
