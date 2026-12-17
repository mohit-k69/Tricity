import {useCallback, useSyncExternalStore} from 'react';
import {markRead, readNotifications, subscribeNotifications} from '../lib/notificationStore';

/** The signed-in user's test-drive notifications (empty when signed out), newest first. */
export function useBookingNotifications(userId: string | null) {
  const notifications = useSyncExternalStore(subscribeNotifications, () =>
    readNotifications(userId),
  );
  const markOneRead = useCallback(
    (id: string) => {
      if (userId !== null) markRead(userId, id);
    },
    [userId],
  );
  const markAllRead = useCallback(() => {
    if (userId !== null) markRead(userId);
  }, [userId]);
  return {notifications, markOneRead, markAllRead};
}
