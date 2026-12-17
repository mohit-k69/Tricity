import type {Booking, BookingUpdates} from '../types/booking';
import type {TestDriveNotification, TestDriveNotificationKind} from '../types/notification';

/** Oldest notifications beyond this are dropped. */
export const MAX_NOTIFICATIONS = 50;

/** One list per signed-in user, so nobody else on the device sees it. */
export function notificationStorageKey(userId: string): string {
  return `tricity:notifications:v1:${userId}`;
}

type BookingSnapshot = Pick<
  Booking,
  'booking_id' | 'preferred_date' | 'showroom_city' | 'status' | 'customer_name'
>;

/**
 * What an update did to a booking: cancelled it, moved it, or nothing worth
 * telling the user about. `previous` is the booking before the change, when known.
 */
export function bookingChangeKind(
  previous: BookingSnapshot | undefined,
  updated: BookingSnapshot,
  updates: BookingUpdates,
): TestDriveNotificationKind | null {
  if (updated.status === 'cancelled') {
    return previous?.status === 'cancelled' ? null : 'cancelled';
  }
  const moved = previous
    ? previous.preferred_date !== updated.preferred_date ||
      previous.showroom_city !== updated.showroom_city
    : updates.preferred_date !== undefined || updates.showroom_city !== undefined;
  return moved ? 'rescheduled' : null;
}

/** A notification describing `booking` after the change, unread. */
export function createBookingNotification({
  id,
  kind,
  booking,
  previous,
  vehicleName,
  now,
}: {
  id: string;
  kind: TestDriveNotificationKind;
  booking: BookingSnapshot;
  previous?: BookingSnapshot;
  vehicleName: string;
  now: Date;
}): TestDriveNotification {
  const notification: TestDriveNotification = {
    id,
    kind,
    bookingId: booking.booking_id,
    vehicleName,
    date: booking.preferred_date,
    city: booking.showroom_city,
    createdAt: now.toISOString(),
    isRead: false,
  };
  if (booking.customer_name) notification.customerName = booking.customer_name;
  if (kind === 'rescheduled' && previous) {
    if (previous.preferred_date !== booking.preferred_date) {
      notification.previousDate = previous.preferred_date;
    }
    if (previous.showroom_city !== booking.showroom_city) {
      notification.previousCity = previous.showroom_city;
    }
  }
  return notification;
}

/** Newest first, capped at MAX_NOTIFICATIONS. */
export function addNotification(
  list: readonly TestDriveNotification[],
  notification: TestDriveNotification,
): TestDriveNotification[] {
  return [notification, ...list].slice(0, MAX_NOTIFICATIONS);
}

/** Marks one notification (or all, with no id) as read; the same list if nothing changed. */
export function markNotificationsRead(
  list: readonly TestDriveNotification[],
  id?: string,
): readonly TestDriveNotification[] {
  if (!list.some((n) => !n.isRead && (id === undefined || n.id === id))) return list;
  return list.map((n) => (id === undefined || n.id === id ? {...n, isRead: true} : n));
}

const KINDS: readonly string[] = ['booked', 'rescheduled', 'cancelled'];

function isNotification(value: unknown): value is TestDriveNotification {
  if (typeof value !== 'object' || value === null) return false;
  const n = value as Record<string, unknown>;
  return (
    typeof n.id === 'string' &&
    typeof n.kind === 'string' &&
    KINDS.includes(n.kind) &&
    typeof n.bookingId === 'string' &&
    typeof n.vehicleName === 'string' &&
    typeof n.date === 'string' &&
    typeof n.city === 'string' &&
    typeof n.createdAt === 'string' &&
    typeof n.isRead === 'boolean'
  );
}

/** Reads a stored list, dropping anything malformed. Never throws. */
export function parseStoredNotifications(raw: string | null): TestDriveNotification[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isNotification).slice(0, MAX_NOTIFICATIONS) : [];
  } catch {
    return [];
  }
}
