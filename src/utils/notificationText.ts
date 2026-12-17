import type {TestDriveNotification} from '../types/notification';
import {formatBookingDate, fromDbDate} from './bookingRules.ts';
import {bookingReference} from './chatBooking.ts';

const SHORT_DAY_FORMAT = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

const TIMESTAMP_FORMAT = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** "Sat, 20 Dec" for a YYYY-MM-DD test-drive day. */
export function formatShortDay(value: string): string {
  const date = fromDbDate(value);
  return date ? SHORT_DAY_FORMAT.format(date) : value;
}

/** "17 Dec 2026, 3:45 pm": when a change was made. */
export function formatTimestamp(isoDate: string): string {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? '' : TIMESTAMP_FORMAT.format(date);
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

/** The collapsed row: a short title and one line about the booking. */
export function describeNotification(notification: TestDriveNotification): {
  title: string;
  summary: string;
} {
  const {vehicleName, date, city, previousDate, previousCity} = notification;
  switch (notification.kind) {
    case 'booked':
      return {title: 'Test drive booked', summary: `${vehicleName} · ${formatShortDay(date)}`};
    case 'rescheduled': {
      const where =
        previousCity && !previousDate ? `now in ${city}` : `now ${formatShortDay(date)}`;
      return {title: 'Test drive rescheduled', summary: `${vehicleName} · ${where}`};
    }
    case 'cancelled':
      return {title: 'Test drive cancelled', summary: `${vehicleName} · ${formatShortDay(date)}`};
  }
}

/** One sentence shown at the top of the expanded details. */
export function notificationMessage(notification: TestDriveNotification): string {
  switch (notification.kind) {
    case 'booked':
      return 'Your test drive is confirmed.';
    case 'rescheduled':
      return notification.previousDate && notification.previousCity
        ? 'Your test drive has a new date and showroom.'
        : notification.previousCity
          ? 'Your test drive has moved to a new showroom.'
          : 'Your test drive has moved to a new date.';
    case 'cancelled':
      return 'This test drive was cancelled. You can book again any time.';
  }
}

export interface NotificationDetail {
  label: string;
  value: string;
  /** What the value was before a reschedule, shown struck through. */
  previous?: string;
}

/** The booking details revealed when a notification is opened. */
export function notificationDetails(notification: TestDriveNotification): NotificationDetail[] {
  const {previousDate, previousCity} = notification;
  const details: NotificationDetail[] = [
    {label: 'Booking ID', value: bookingReference(notification.bookingId)},
    {label: 'Car', value: notification.vehicleName},
    {
      label: 'Date',
      value: formatBookingDate(notification.date),
      ...(previousDate ? {previous: formatBookingDate(previousDate)} : {}),
    },
    {
      label: 'Showroom',
      value: notification.city,
      ...(previousCity ? {previous: previousCity} : {}),
    },
  ];
  if (notification.customerName) {
    details.push({label: 'Booked for', value: notification.customerName});
  }
  details.push({
    label: 'Status',
    value: notification.kind === 'cancelled' ? 'Cancelled' : 'Confirmed',
  });
  return details;
}

export interface NotificationGroup {
  label: 'Today' | 'Yesterday' | 'Earlier';
  notifications: TestDriveNotification[];
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Splits a newest-first list into Today / Yesterday / Earlier, skipping empty groups. */
export function groupNotificationsByDay(
  notifications: readonly TestDriveNotification[],
  now: Date = new Date(),
): NotificationGroup[] {
  const today = startOfDay(now);
  const yesterday = startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const groups: NotificationGroup[] = [
    {label: 'Today', notifications: []},
    {label: 'Yesterday', notifications: []},
    {label: 'Earlier', notifications: []},
  ];
  for (const notification of notifications) {
    const day = startOfDay(new Date(notification.createdAt));
    const index = day >= today ? 0 : day >= yesterday ? 1 : 2;
    groups[index]!.notifications.push(notification);
  }
  return groups.filter((group) => group.notifications.length > 0);
}
