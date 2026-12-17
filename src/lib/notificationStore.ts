import type {TestDriveNotification} from '../types/notification';
import {
  addNotification,
  markNotificationsRead,
  notificationStorageKey,
  parseStoredNotifications,
} from '../utils/bookingNotifications';

/**
 * Test-drive notifications, saved on this device per signed-in user.
 * Components read them through useBookingNotifications.
 */
const EMPTY: readonly TestDriveNotification[] = [];
const cache = new Map<string, readonly TestDriveNotification[]>();
const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function emit() {
  for (const listener of listeners) listener();
}

export function readNotifications(userId: string | null): readonly TestDriveNotification[] {
  if (userId === null) return EMPTY;
  const cached = cache.get(userId);
  if (cached) return cached;
  const list = parseStoredNotifications(storage()?.getItem(notificationStorageKey(userId)) ?? null);
  cache.set(userId, list);
  return list;
}

function write(userId: string, list: readonly TestDriveNotification[]) {
  if (list === readNotifications(userId)) return;
  cache.set(userId, list);
  try {
    storage()?.setItem(notificationStorageKey(userId), JSON.stringify(list));
  } catch {
    // Storage full or blocked: the list still shows for this visit.
  }
  emit();
}

export function pushNotification(userId: string, notification: TestDriveNotification) {
  write(userId, addNotification(readNotifications(userId), notification));
}

/** Marks one notification read, or all of them when `id` is left out. */
export function markRead(userId: string, id?: string) {
  write(userId, markNotificationsRead(readNotifications(userId), id));
}

export function subscribeNotifications(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab of the app changed the list.
  const onStorage = () => {
    cache.clear();
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}
