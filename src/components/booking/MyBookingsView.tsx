import {CalendarDays, CircleCheck} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {useAuth} from '../../context/AuthContext';
import {useMyBookings} from '../../hooks/useMyBookings';
import {BackLink, RetryButton} from '../ui/Button';
import {IconCircle} from '../ui/IconCircle';
import {BookingItem, type BookingAction} from './BookingItem';

/** Which booking has an action panel open, and which one. */
type Mode = {bookingId: string; kind: BookingAction} | null;

/** The signed-in user's test drives, shown inside the profile sheet. */
export function MyBookingsView({titleId, onBack}: {titleId: string; onBack: () => void}) {
  const auth = useAuth();
  const userId = auth.user?.id ?? null;
  const {data, isPending, isError, isFetching, refetch} = useMyBookings(userId);
  const [mode, setMode] = useState<Mode>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  // Inline confirmation: the app's toast sits underneath open sheets.
  const [notice, setNotice] = useState<{text: string; id: number} | null>(null);
  const showNotice = (text: string) => setNotice({text, id: Date.now()});

  useEffect(() => {
    backRef.current?.focus({preventScroll: true});
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 2400);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  return (
    <div className="animate-fade-up pt-3">
      <BackLink ref={backRef} onClick={onBack}>
        Profile
      </BackLink>
      <h2
        id={titleId}
        className="mt-1 text-[22px] font-semibold tracking-[-0.02em] text-ink-primary"
      >
        My bookings
      </h2>

      <p
        role="status"
        className={
          notice
            ? 'animate-fade-in mt-3 flex items-center gap-2 rounded-2xl bg-brand/[0.08] px-3.5 py-3 text-[13.5px] font-medium text-brand'
            : 'sr-only'
        }
      >
        {notice ? (
          <CircleCheck
            key={notice.id}
            className="h-[18px] w-[18px] shrink-0"
            strokeWidth={2.2}
            aria-hidden="true"
          />
        ) : null}
        {notice?.text ?? ''}
      </p>

      {isPending ? (
        <div aria-busy="true" className="mt-4 flex flex-col gap-3">
          <span className="sr-only">Loading your bookings</span>
          {[0, 1].map((index) => (
            <div
              key={index}
              aria-hidden="true"
              className="flex animate-pulse gap-3 rounded-2xl border border-border-hairline p-3"
            >
              <div className="h-14 w-14 shrink-0 rounded-xl bg-surface-placeholder" />
              <div className="flex flex-1 flex-col gap-2 pt-1">
                <div className="h-[13px] w-[60%] rounded-full bg-surface-skeleton" />
                <div className="h-[11px] w-[80%] rounded-full bg-surface-pill" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div role="alert" className="mt-6 flex flex-col items-center text-center">
          <p className="text-[14px] leading-relaxed text-ink-secondary">
            Couldn't load your bookings. Check your connection and try again.
          </p>
          <RetryButton onRetry={() => void refetch()} isRetrying={isFetching} className="mt-3" />
        </div>
      ) : data.bookings.length === 0 ? (
        <div className="mt-6 flex flex-col items-center pb-4 text-center">
          <IconCircle icon={CalendarDays} />
          <p className="mt-3 text-[16px] font-semibold tracking-[-0.01em] text-ink-primary">
            No test drives yet
          </p>
          <p className="mt-1 max-w-[270px] text-[14px] leading-relaxed text-ink-secondary">
            Tap "Book Test Drive" on any available car to book one.
          </p>
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {data.bookings.map((booking) => (
            <BookingItem
              key={booking.booking_id}
              booking={booking}
              car={data.cars.get(booking.car_id) ?? null}
              mode={mode?.bookingId === booking.booking_id ? mode.kind : null}
              onModeChange={(kind) => setMode(kind ? {bookingId: booking.booking_id, kind} : null)}
              userId={userId}
              onNotice={showNotice}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
