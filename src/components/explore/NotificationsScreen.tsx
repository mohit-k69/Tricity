import {Bell, CalendarCheck, CalendarClock, CalendarX, ChevronDown} from 'lucide-react';
import {forwardRef, useState} from 'react';
import {useScrolled} from '../../hooks/useScrolled';
import type {TestDriveNotification, TestDriveNotificationKind} from '../../types/notification';
import {
  describeNotification,
  formatRelativeTime,
  formatTimestamp,
  groupNotificationsByDay,
  notificationDetails,
  notificationMessage,
} from '../../utils/notificationText';
import {BackHeader} from '../layout/BackHeader';

interface NotificationsScreenProps {
  notifications: readonly TestDriveNotification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onBack: () => void;
}

const KIND_ICONS: Record<TestDriveNotificationKind, typeof CalendarCheck> = {
  booked: CalendarCheck,
  rescheduled: CalendarClock,
  cancelled: CalendarX,
};

export const NotificationsScreen = forwardRef<HTMLDivElement, NotificationsScreenProps>(
  function NotificationsScreen({notifications, onMarkRead, onMarkAllRead, onBack}, scrollRef) {
    const {isScrolled, onScroll} = useScrolled();
    const [openIds, setOpenIds] = useState<ReadonlySet<string>>(() => new Set());
    const unreadCount = notifications.filter((n) => !n.isRead).length;

    const toggle = (notification: TestDriveNotification) => {
      const isOpening = !openIds.has(notification.id);
      setOpenIds((current) => {
        const next = new Set(current);
        if (isOpening) next.add(notification.id);
        else next.delete(notification.id);
        return next;
      });
      if (isOpening && !notification.isRead) onMarkRead(notification.id);
    };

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
              When you book a test drive, updates about it (confirmed, rescheduled or cancelled)
              will show up here.
            </p>
          </main>
        ) : (
          <main aria-label="Notifications" className="px-4 pb-10">
            <div className="flex min-h-9 items-center justify-between gap-3 pb-1">
              <p className="text-[13px] text-ink-secondary" aria-live="polite">
                {unreadCount === 0 ? 'All caught up' : `${unreadCount} unread`}
              </p>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="-mr-2 rounded-full px-2 py-1.5 text-[13px] font-semibold text-ink-primary underline-offset-2 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
                >
                  Mark all as read
                </button>
              ) : null}
            </div>

            {groupNotificationsByDay(notifications).map((group) => (
              <section key={group.label} aria-labelledby={`notifications-${group.label}`}>
                <h2
                  id={`notifications-${group.label}`}
                  className="pb-2.5 pt-4 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-secondary"
                >
                  {group.label}
                </h2>
                <ul className="flex flex-col gap-2.5">
                  {group.notifications.map((notification) => (
                    <NotificationItem
                      key={notification.id}
                      notification={notification}
                      isOpen={openIds.has(notification.id)}
                      onToggle={() => toggle(notification)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </main>
        )}
      </div>
    );
  },
);

function NotificationItem({
  notification,
  isOpen,
  onToggle,
}: {
  notification: TestDriveNotification;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const Icon = KIND_ICONS[notification.kind];
  const {title, summary} = describeNotification(notification);
  const isCancelled = notification.kind === 'cancelled';
  const detailsId = `notification-${notification.id}-details`;

  return (
    <li
      className={`overflow-hidden rounded-2xl border transition-colors duration-150 ${
        notification.isRead ? 'border-border-hairline bg-white' : 'border-brand/15 bg-brand/[0.04]'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={detailsId}
        className="flex w-full items-center gap-3 p-3.5 text-left transition-colors hover:bg-black/[0.015] active:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink-primary/25"
      >
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
            isCancelled ? 'bg-surface-pill text-ink-secondary' : 'bg-brand/10 text-brand'
          }`}
        >
          <Icon className="h-[19px] w-[19px]" strokeWidth={1.9} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-ink-primary">
              {title}
              {notification.isRead ? null : <span className="sr-only"> (unread)</span>}
            </span>
            <time
              dateTime={notification.createdAt}
              className="flex shrink-0 items-center gap-1.5 text-[12px] text-ink-secondary"
            >
              {notification.isRead ? null : (
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-brand" />
              )}
              {formatRelativeTime(notification.createdAt)}
            </time>
          </span>
          <span className="mt-0.5 block truncate text-[13.5px] leading-snug text-ink-secondary">
            {summary}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          strokeWidth={2}
          className={`h-[18px] w-[18px] shrink-0 text-ink-secondary transition-transform duration-200 motion-reduce:transition-none ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      <div
        id={detailsId}
        role="region"
        aria-label={`${title} details`}
        inert={!isOpen}
        className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${
          isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="mx-3.5 mb-3.5 border-t border-border-hairline pt-3">
            <p className="text-[13.5px] leading-snug text-ink-primary">
              {notificationMessage(notification)}
            </p>
            <dl className="mt-3 flex flex-col gap-2 rounded-xl bg-surface-pill/70 px-3 py-2.5">
              {notificationDetails(notification).map((detail) => (
                <div key={detail.label} className="flex items-start justify-between gap-4">
                  <dt className="shrink-0 text-[12.5px] text-ink-secondary">{detail.label}</dt>
                  <dd className="min-w-0 text-right text-[13px] font-medium text-ink-primary">
                    {detail.previous ? (
                      <>
                        <span className="sr-only">Changed from </span>
                        <s className="block text-[12px] font-normal text-ink-secondary">
                          {detail.previous}
                        </s>
                        <span className="sr-only"> to </span>
                      </>
                    ) : null}
                    <span className={detail.label === 'Booking ID' ? 'font-mono' : undefined}>
                      {detail.value}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-2.5 text-[12px] text-ink-secondary">
              Updated {formatTimestamp(notification.createdAt)}
            </p>
          </div>
        </div>
      </div>
    </li>
  );
}
