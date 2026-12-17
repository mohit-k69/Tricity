/**
 * Notifications are limited to test-drive updates. Nothing else (offers,
 * marketing, app news) belongs in this inbox.
 */
export type TestDriveNotificationKind = 'booked' | 'rescheduled' | 'cancelled';

/** A snapshot of one booking change, kept as it was when the change was made. */
export interface TestDriveNotification {
  id: string;
  kind: TestDriveNotificationKind;
  /** The booking's uuid (shown to the user as a "TD-…" Booking ID). */
  bookingId: string;
  vehicleName: string;
  /** Test-drive day, YYYY-MM-DD. */
  date: string;
  /** Showroom city. */
  city: string;
  /** For reschedules: the day it moved from, when that changed. */
  previousDate?: string;
  /** For reschedules: the city it moved from, when that changed. */
  previousCity?: string;
  /** Name on the booking. */
  customerName?: string;
  /** ISO date-time the change was made. */
  createdAt: string;
  isRead: boolean;
}
