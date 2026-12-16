import {CalendarClock, CalendarPlus, CalendarX2, ChevronLeft, ChevronRight} from 'lucide-react';
import {useState, type ReactNode} from 'react';
import type {LucideIcon} from 'lucide-react';
import {useBookingMutations, useMyBookings} from '../../hooks/useMyBookings';
import {BOOKING_FALLBACK_MESSAGE, type Booking} from '../../types/booking';
import type {ChatBookingAction} from '../../types/chat';
import {userMessage} from '../../types/errors';
import {formatBookingDate} from '../../utils/bookingRules';
import {carYearTitle} from '../../utils/carFormat';
import {
  bookingCarName,
  bookingReference,
  findByReference,
  manageBookingsQuestion,
  NEW_TEST_DRIVE_PROMPT,
  upcomingBookings,
} from '../../utils/chatBooking';
import {RescheduleForm} from '../booking/RescheduleForm';
import {TestDriveCard} from '../booking/TestDriveCard';
import {PrimaryButton} from '../ui/Button';
import {FormError} from '../ui/Form';
import {Spinner} from '../ui/Spinner';
import type {Finish} from './chatBookingTypes';

type Step =
  | {kind: 'menu'}
  | {kind: 'choose'; next: 'reschedule' | 'cancel'}
  | {kind: 'reschedule' | 'cancel'; bookingId: string};

/**
 * "Manage Bookings" in the chat, for a signed-in customer: their current
 * test drives as cards, then one question with three clear choices
 * (reschedule, cancel, book another). Picking one keeps the booking's card in
 * view and shows just that step below it. Every change is made with the
 * customer's own session.
 */
export function ChatBookingsOverview({
  action,
  userId,
  idPrefix,
  titleId,
  onAsk,
  onDone,
}: {
  action: ChatBookingAction;
  userId: string;
  idPrefix: string;
  /** Id for the (visually hidden) heading that names this region. */
  titleId: string;
  onAsk: (text: string) => void;
  onDone: Finish;
}) {
  const {data, isPending, isError, refetch} = useMyBookings(userId);
  const {update} = useBookingMutations(userId);
  const [today] = useState(() => new Date());
  const [step, setStep] = useState<Step>({kind: 'menu'});
  const [error, setError] = useState<string | null>(null);
  const errorId = `${idPrefix}-overview-error`;

  const frame = (children: ReactNode) => (
    <section aria-labelledby={titleId} className="animate-fade-up mt-3">
      <h3 id={titleId} className="sr-only">
        Your test drives
      </h3>
      {children}
    </section>
  );

  if (isPending) {
    return frame(
      <div className="flex justify-center py-4 text-ink-secondary">
        <Spinner />
      </div>,
    );
  }
  if (isError || !data) {
    return frame(
      <div className="text-[13.5px] text-ink-secondary">
        <p>We couldn&rsquo;t load your test drives.</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-1 font-semibold text-brand"
        >
          Try again
        </button>
      </div>,
    );
  }

  const upcoming = upcomingBookings(data.bookings, today);
  const carOf = (booking: Booking) => data.cars.get(booking.car_id);
  const nameOf = (booking: Booking) => {
    const car = carOf(booking);
    return car ? carYearTitle(car) : bookingCarName(car);
  };
  const isUpcoming = (booking: Booking) =>
    upcoming.some((item) => item.booking_id === booking.booking_id);

  // A Booking ID the customer quoted, looked up in their own bookings only.
  const quoted = findByReference(data.bookings, action.bookingRef);
  const quotedMissing = Boolean(action.bookingRef) && !quoted;
  const shown = quoted ? [quoted] : upcoming;
  const changeable = shown.filter(isUpcoming);
  const askForNew = () => onAsk(NEW_TEST_DRIVE_PROMPT);

  const missingNote = quotedMissing ? (
    <p className="mb-2 text-[13px] leading-snug text-ink-secondary">
      We couldn&rsquo;t find Booking ID {action.bookingRef} in your account.
    </p>
  ) : null;

  if (shown.length === 0) {
    return frame(
      <>
        {missingNote}
        <p className="text-[14.5px] leading-relaxed text-ink-primary">
          You don&rsquo;t have any upcoming test drives right now.
        </p>
        <ChoiceList
          label="What next"
          choices={[{icon: CalendarPlus, label: 'Book a test drive', onSelect: askForNew}]}
        />
      </>,
    );
  }

  const backToMenu = () => {
    setError(null);
    setStep({kind: 'menu'});
  };
  const start = (next: 'reschedule' | 'cancel') => {
    setError(null);
    setStep(
      changeable.length === 1
        ? {kind: next, bookingId: changeable[0].booking_id}
        : {kind: 'choose', next},
    );
  };

  if (step.kind === 'choose') {
    const verb = step.next === 'reschedule' ? 'reschedule' : 'cancel';
    return frame(
      <div className="rounded-2xl border border-border-hairline bg-white p-3.5">
        <p className="text-[14px] font-semibold text-ink-primary">
          Which test drive would you like to {verb}?
        </p>
        <ul className="mt-2.5 flex flex-col gap-2">
          {changeable.map((booking) => (
            <li key={booking.booking_id}>
              <button
                type="button"
                onClick={() => setStep({kind: step.next, bookingId: booking.booking_id})}
                className="flex w-full items-center gap-3 rounded-xl border border-border-subtle px-3 py-2.5 text-left transition-colors hover:border-border-hover hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-ink-primary">
                    {nameOf(booking)}
                  </span>
                  <span className="block text-[12.5px] text-ink-secondary">
                    {formatBookingDate(booking.preferred_date)} · {booking.showroom_city}
                  </span>
                  <span className="mt-0.5 block font-mono text-[11.5px] font-semibold tracking-[0.03em] text-ink-secondary">
                    {bookingReference(booking.booking_id)}
                  </span>
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-ink-secondary"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </ul>
        <BackButton onClick={backToMenu} />
      </div>,
    );
  }

  if (step.kind === 'reschedule' || step.kind === 'cancel') {
    const selected = changeable.find((booking) => booking.booking_id === step.bookingId);
    if (!selected) {
      // Gone since it was picked (e.g. changed in another tab): back to the list.
      return frame(
        <div className="text-[13.5px] text-ink-secondary">
          <p>That test drive can&rsquo;t be changed any more.</p>
          <BackButton onClick={backToMenu} />
        </div>,
      );
    }
    const carName = nameOf(selected);

    const handleCancel = async () => {
      setError(null);
      try {
        const booking = await update.mutateAsync({
          bookingId: selected.booking_id,
          updates: {status: 'cancelled'},
        });
        onDone({kind: 'cancelled', booking, carName});
      } catch (caught) {
        setError(userMessage(caught, BOOKING_FALLBACK_MESSAGE));
      }
    };

    return frame(
      <>
        <TestDriveCard booking={selected} car={carOf(selected)} today={today} />
        <div className="mt-3 rounded-2xl border border-border-hairline bg-white p-3.5">
          {step.kind === 'reschedule' ? (
            <>
              <p className="text-[14px] font-semibold text-ink-primary">Pick a new date</p>
              <RescheduleForm
                booking={selected}
                isBusy={update.isPending}
                keepLabel="Back"
                onCancel={backToMenu}
                onSubmit={async (updates) => {
                  try {
                    const booking = await update.mutateAsync({
                      bookingId: selected.booking_id,
                      updates,
                    });
                    onDone({kind: 'rescheduled', booking, carName});
                    return null;
                  } catch (caught) {
                    return userMessage(caught, BOOKING_FALLBACK_MESSAGE);
                  }
                }}
              />
            </>
          ) : (
            <>
              <p className="text-[14px] font-semibold text-ink-primary">Cancel this test drive?</p>
              <p className="mt-1 text-[13px] leading-snug text-ink-secondary">
                We&rsquo;ll let our {selected.showroom_city} showroom know. You can book again
                anytime.
              </p>
              <FormError id={errorId} message={error} spacing="mt-2" />
              <PrimaryButton
                type="button"
                size="compact"
                isBusy={update.isPending}
                onClick={() => void handleCancel()}
                className="mt-3"
              >
                Yes, cancel it
              </PrimaryButton>
              <button
                type="button"
                disabled={update.isPending}
                onClick={backToMenu}
                className="mt-1 flex h-9 w-full items-center justify-center rounded-2xl text-[14px] font-semibold text-ink-secondary transition-colors hover:text-ink-primary disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
              >
                Keep it
              </button>
            </>
          )}
        </div>
      </>,
    );
  }

  // The menu: the cards, then one question with clear choices.
  const choices: Choice[] = [
    ...(changeable.length > 0
      ? [
          {
            icon: CalendarClock,
            label: changeable.length === 1 ? 'Reschedule' : 'Reschedule a test drive',
            onSelect: () => start('reschedule'),
          },
          {
            icon: CalendarX2,
            label: changeable.length === 1 ? 'Cancel booking' : 'Cancel a test drive',
            onSelect: () => start('cancel'),
          },
        ]
      : []),
    {icon: CalendarPlus, label: 'Book another test drive', onSelect: askForNew},
  ];

  return frame(
    <>
      {missingNote}
      <ul aria-label="Your current test drives" className="flex flex-col gap-3">
        {shown.map((booking) => (
          <li key={booking.booking_id}>
            <TestDriveCard booking={booking} car={carOf(booking)} today={today} />
          </li>
        ))}
      </ul>
      <p className="mt-3.5 text-[14.5px] leading-relaxed text-ink-primary">
        {changeable.length > 0
          ? manageBookingsQuestion(shown.length)
          : 'This booking can’t be changed any more. Would you like to book another test drive?'}
      </p>
      <ChoiceList label="What would you like to do?" choices={choices} />
    </>,
  );
}

interface Choice {
  icon: LucideIcon;
  label: string;
  onSelect: () => void;
}

/** Full-width choices in one rounded group, like a settings list: easy to scan and tap. */
function ChoiceList({label, choices}: {label: string; choices: readonly Choice[]}) {
  return (
    <ul
      aria-label={label}
      className="mt-2.5 divide-y divide-border-hairline overflow-hidden rounded-2xl border border-border-hairline bg-white"
    >
      {choices.map(({icon: Icon, label: text, onSelect}) => (
        <li key={text}>
          <button
            type="button"
            onClick={onSelect}
            className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2.5 text-left text-[14px] font-semibold text-ink-primary transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand/[0.08] text-brand">
              <Icon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="flex-1">{text}</span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-ink-secondary"
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
        </li>
      ))}
    </ul>
  );
}

function BackButton({onClick}: {onClick: () => void}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-2.5 flex items-center gap-1 rounded text-[13px] font-semibold text-ink-secondary transition-colors hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
    >
      <ChevronLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
      Back
    </button>
  );
}
