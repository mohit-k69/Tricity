import {Bell, CalendarCheck, CalendarClock, CalendarX} from 'lucide-react';
import {forwardRef} from 'react';
import {useScrolled} from '../hooks/useScrolled';
import type {
  TestDriveNotification,
  TestDriveNotificationKind,
} from '../types/notification';
import {describeNotification, formatRelativeTime} from '../utils/notificationText';
import {BackHeader} from './BackHeader';

interface NotificationsScreenProps {
  notifications: readonly TestDriveNotification[];
  onBack: () => void;
}

const KIND_ICONS: Record<TestDriveNotificationKind, typeof CalendarCheck> = {
  booked: CalendarCheck,
  rescheduled: CalendarClock,
  cancelled: CalendarX,
};

export const NotificationsScreen = forwardRef<HTMLDivElement, NotificationsScreenProps>(
  function NotificationsScreen({notifications, onBack}, scrollRef) {
    const {isScrolled, onScroll} = useScrolled();

    return (
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex h-full flex-col overflow-y-auto overscroll-y-contain bg-white"
      >
        <BackHeader
          title="Notifications"
          subtitle="Test drive updates"
          onBack={onBack}
          isScrolled={isScrolled}
        />

        {notifications.length === 0 ? (
          <main
            aria-label="Notifications"
            className="flex flex-1 flex-col items-center justify-center px-8 pb-16 text-center"
          >
            <div
              aria-hidden="true"
              className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-pill text-ink-primary"
            >
              <Bell className="h-6 w-6" strokeWidth={1.75} />
            </div>
            <h2 className="mt-4 text-[18px] font-semibold leading-snug tracking-[-0.015em] text-ink-primary">
              No notifications yet
            </h2>
            <p className="mt-1.5 max-w-[280px] text-[14px] leading-relaxed text-ink-secondary">
              When you book a test drive, updates about it (confirmed,
              rescheduled or cancelled) will show up here.
            </p>
          </main>
        ) : (
          <main aria-label="Notifications" className="pb-8">
            <ul className="divide-y divide-border-hairline">
              {notifications.map((notification) => {
                const Icon = KIND_ICONS[notification.kind];
                const {title, body} = describeNotification(notification);
                const isCancelled = notification.kind === 'cancelled';
                return (
                  <li
                    key={notification.id}
                    className={`flex gap-3 px-4 py-4 ${
                      notification.isRead ? '' : 'bg-brand/[0.04]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                        isCancelled
                          ? 'bg-surface-pill text-ink-secondary'
                          : 'bg-brand/10 text-brand'
                      }`}
                    >
                      <Icon className="h-[19px] w-[19px]" strokeWidth={1.9} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[14.5px] font-semibold text-ink-primary">
                          {title}
                          {notification.isRead ? null : (
                            <span className="sr-only"> (unread)</span>
                          )}
                        </p>
                        <time
                          dateTime={notification.createdAt}
                          className="shrink-0 text-[12px] text-ink-secondary"
                        >
                          {formatRelativeTime(notification.createdAt)}
                        </time>
                      </div>
                      <p className="mt-0.5 text-[13.5px] leading-snug text-ink-secondary">
                        {body}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </main>
        )}
      </div>
    );
  },
);
