/**
 * Notifications are limited to test-drive updates. Nothing else (offers,
 * marketing, app news) belongs in this inbox.
 */
export type TestDriveNotificationKind = 'booked' | 'rescheduled' | 'cancelled';

export interface TestDriveNotification {
  id: string;
  kind: TestDriveNotificationKind;
  vehicleName: string;
  /** Where the test drive happens, e.g. "Sector 22, Chandigarh". */
  location: string;
  /** ISO date-time of the (new) test-drive slot. */
  scheduledAt: string;
  /** For reschedules: the slot it moved from. */
  previousScheduledAt?: string;
  /** ISO date-time the update was sent. */
  createdAt: string;
  isRead: boolean;
}
