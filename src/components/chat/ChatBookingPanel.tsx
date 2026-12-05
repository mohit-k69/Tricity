import {CalendarDays, Check, MapPin} from 'lucide-react';
import {useEffect, useId, useRef, useState, type FormEvent, type ReactNode} from 'react';
import {checkTestDriveAvailability} from '../../api/bookings';
import {useAuth} from '../../context/AuthContext';
import {useLatestRef} from '../../hooks/useLatestRef';
import {useBookingMutations, useMyBookings} from '../../hooks/useMyBookings';
import {AVAILABILITY_MESSAGES} from '../../services/bookingService';
import {AuthError} from '../../types/auth';
import {BOOKING_FALLBACK_MESSAGE, type Booking, type ShowroomCity} from '../../types/booking';
import type {Car} from '../../types/car';
import type {BookingIntent, ChatMessage} from '../../types/chat';
import {userMessage} from '../../types/errors';
import {
  bookableDateRange,
  formatBookingDate,
  fromDbDate,
  preferredDateProblem,
  toDbDate,
} from '../../utils/bookingRules';
import {
  bookingCarName,
  bookingPanelText,
  bookingsFor,
  matchBookingHint,
  rescheduleStart,
  type BookingCar,
} from '../../utils/chatBooking';
import {ShowroomCityPicker} from '../booking/ShowroomCityPicker';
import {RetryButton} from '../ui/Button';
import {FieldLabel, FormError} from '../ui/Form';
import {Spinner} from '../ui/Spinner';
import {fieldClass} from '../ui/styles';
import {AssistantAvatar} from './AssistantAvatar';
import {ChatSignInCard} from './ChatSignInCard';

type BookingPanelMessage = Extract<ChatMessage, {role: 'booking'}>;

const SIGN_IN_REASONS: Record<BookingIntent['type'], string> = {
  view: 'Sign in to see your test drives.',
  reschedule: 'Sign in so I can find your test drive and change it.',
  cancel: 'Sign in so I can find your test drive and cancel it.',
  book: 'Sign in to book your test drive.',
};

/**
 * Rizz's in-chat booking assistant: signs the customer in if needed, finds
 * their own bookings (their session + row-level security), asks which one
 * and for the new date / showroom, checks availability, and changes nothing
 * until they confirm. The chat function never sees or touches bookings.
 */
export function ChatBookingPanel({
  panel,
  onSelectBooking,
  onFinish,
  onBookCar,
}: {
  panel: BookingPanelMessage;
  onSelectBooking: (bookingId: string | undefined) => void;
  /** Closes the panel; a note is added to the conversation as Rizz's reply. */
  onFinish: (note?: string, status?: 'done' | 'closed') => void;
  /** Opens the booking sheet for a car (the same one Explore uses). */
  onBookCar: (car: Car) => void;
}) {
  const auth = useAuth();
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [signedInHere, setSignedInHere] = useState(false);
  const isSignedIn = auth.user !== null && !needsSignIn;

  // Booking a car: the card's own button works once signed in. If the
  // customer signed in here for it, open the booking sheet straight away.
  const car = panel.car;
  const isBook = panel.intent.type === 'book';
  const handedOff = useRef(false);
  useEffect(() => {
    if (!isBook || !isSignedIn || !car || handedOff.current) return;
    handedOff.current = true;
    if (signedInHere) onBookCar(car);
    onFinish(undefined, signedInHere ? 'done' : 'closed');
  }, [isBook, isSignedIn, signedInHere, car, onBookCar, onFinish]);

  let content: ReactNode;
  if (!isSignedIn) {
    content = (
      <ChatSignInCard
        auth={auth}
        email={auth.knownEmail}
        reason={SIGN_IN_REASONS[panel.intent.type]}
        onSignedIn={() => {
          setNeedsSignIn(false);
          setSignedInHere(true);
        }}
        onDismiss={() =>
          onFinish(
            'No problem. Sign in whenever you like and I can help with your test drives.',
            'closed',
          )
        }
      />
    );
  } else if (isBook) {
    content = null;
  } else {
    content = (
      <ManageBookings
        panel={panel}
        userId={auth.user!.id}
        onSelectBooking={onSelectBooking}
        onFinish={onFinish}
        onSessionExpired={() => setNeedsSignIn(true)}
      />
    );
  }

  if (!content) return null;
  return (
    <div className="flex gap-2.5">
      <AssistantAvatar />
      <div className="min-w-0 flex-1">{content}</div>
    </div>
  );
}

type Step =
  | {kind: 'pick'}
  | {kind: 'details'}
  | {kind: 'confirm-reschedule'; date: string; city: ShowroomCity}
  | {kind: 'confirm-cancel'};

function ManageBookings({
  panel,
  userId,
  onSelectBooking,
  onFinish,
  onSessionExpired,
}: {
  panel: BookingPanelMessage;
  userId: string;
  onSelectBooking: (bookingId: string | undefined) => void;
  onFinish: (note?: string, status?: 'done' | 'closed') => void;
  onSessionExpired: () => void;
}) {
  const {data, isPending, isError, error, refetch, isFetching} = useMyBookings(userId);
  const {reschedule, cancel} = useBookingMutations(userId);
  const [today] = useState(() => new Date());
  // 'view' can turn into a reschedule or cancel from the list.
  const [action, setAction] = useState<BookingIntent['type']>(panel.intent.type);
  const [step, setStep] = useState<Step>({kind: 'pick'});

  useEffect(() => {
    if (isError && error instanceof AuthError) onSessionExpired();
  }, [isError, error, onSessionExpired]);

  if (isPending) {
    return (
      <PanelCard>
        <p className="flex items-center gap-2 text-[14px] text-ink-secondary">
          <Spinner className="h-4 w-4" /> Looking up your test drives…
        </p>
      </PanelCard>
    );
  }
  if (isError) {
    return (
      <PanelCard>
        <p className="text-[14px] text-ink-primary">
          {userMessage(error, BOOKING_FALLBACK_MESSAGE)}
        </p>
        <RetryButton
          onRetry={() => void refetch()}
          isRetrying={isFetching}
          size="sm"
          className="mt-2.5"
        />
      </PanelCard>
    );
  }

  const cars = data.cars as ReadonlyMap<string, BookingCar>;
  const candidates = bookingsFor(action, data.bookings, today);
  const chosen =
    candidates.find((booking) => booking.booking_id === panel.selectedBookingId) ??
    (action === 'view'
      ? undefined
      : candidates.length === 1
        ? candidates[0]
        : (matchBookingHint(candidates, cars, panel.intent.bookingHint) ?? undefined));
  const carName = (booking: Booking) => bookingCarName(booking, cars.get(booking.car_id));

  const handleFailure = (caught: unknown): string => {
    if (caught instanceof AuthError) onSessionExpired();
    return userMessage(caught, BOOKING_FALLBACK_MESSAGE);
  };

  // --- Listing ---------------------------------------------------------------
  if (action === 'view') {
    if (candidates.length === 0) {
      return (
        <PanelCard>
          <p className="text-[14px] text-ink-primary">You don't have any test drives booked yet.</p>
        </PanelCard>
      );
    }
    return (
      <PanelCard title="Your test drives">
        <ul className="flex flex-col gap-2">
          {candidates.slice(0, 6).map((booking) => (
            <li key={booking.booking_id} className="rounded-xl bg-surface-pill/60 p-2.5">
              <BookingLine booking={booking} name={carName(booking)} />
              {booking.status === 'confirmed' ? (
                <div className="mt-2 flex gap-2">
                  <SmallButton
                    onClick={() => {
                      onSelectBooking(booking.booking_id);
                      setAction('reschedule');
                      setStep({kind: 'details'});
                    }}
                  >
                    Reschedule
                  </SmallButton>
                  <SmallButton
                    tone="danger"
                    onClick={() => {
                      onSelectBooking(booking.booking_id);
                      setAction('cancel');
                      setStep({kind: 'confirm-cancel'});
                    }}
                  >
                    Cancel
                  </SmallButton>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </PanelCard>
    );
  }

  if (candidates.length === 0) {
    return (
      <PanelCard>
        <p className="text-[14px] text-ink-primary">
          You don't have any active test drives to {action === 'cancel' ? 'cancel' : 'change'}.
        </p>
      </PanelCard>
    );
  }

  // --- Which booking? ----------------------------------------------------------
  if (!chosen) {
    return (
      <PanelCard
        title={`Which test drive would you like to ${action === 'cancel' ? 'cancel' : 'move'}?`}
      >
        <ul className="flex flex-col gap-2">
          {candidates.map((booking) => (
            <li key={booking.booking_id}>
              <button
                type="button"
                onClick={() => {
                  onSelectBooking(booking.booking_id);
                  setStep({kind: action === 'cancel' ? 'confirm-cancel' : 'details'});
                }}
                className="w-full rounded-xl border border-border-subtle bg-white p-2.5 text-left transition-colors hover:border-border-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
              >
                <BookingLine booking={booking} name={carName(booking)} />
              </button>
            </li>
          ))}
        </ul>
      </PanelCard>
    );
  }

  // --- Cancel ------------------------------------------------------------------
  if (action === 'cancel') {
    return (
      <ConfirmCard
        question={bookingPanelText.cancelQuestion(carName(chosen), chosen)}
        confirmLabel="Yes, cancel it"
        cancelLabel="Keep it"
        tone="danger"
        onConfirm={async () => {
          try {
            await cancel.mutateAsync(chosen.booking_id);
            onFinish(bookingPanelText.cancelled(carName(chosen), chosen));
            return null;
          } catch (caught) {
            return handleFailure(caught);
          }
        }}
        onBack={() => onFinish(bookingPanelText.kept(carName(chosen)), 'closed')}
      />
    );
  }

  // --- Reschedule --------------------------------------------------------------
  if (step.kind === 'confirm-reschedule') {
    return (
      <ConfirmCard
        question={bookingPanelText.rescheduleQuestion(
          carName(chosen),
          chosen,
          step.date,
          step.city,
        )}
        confirmLabel="Yes, reschedule"
        cancelLabel="Change date"
        onConfirm={async () => {
          try {
            await reschedule.mutateAsync({
              bookingId: chosen.booking_id,
              changes: {preferred_date: step.date, showroom_city: step.city},
            });
            onFinish(bookingPanelText.rescheduled(carName(chosen), step.date, step.city));
            return null;
          } catch (caught) {
            return handleFailure(caught);
          }
        }}
        onBack={() => setStep({kind: 'details'})}
      />
    );
  }

  return (
    <RescheduleDetails
      key={chosen.booking_id}
      booking={chosen}
      name={carName(chosen)}
      start={rescheduleStart(chosen, panel.intent, today)}
      onAvailable={(date, city) => setStep({kind: 'confirm-reschedule', date, city})}
      onFailure={handleFailure}
      onChangeBooking={
        candidates.length > 1
          ? () => {
              onSelectBooking(undefined);
              setStep({kind: 'pick'});
            }
          : undefined
      }
    />
  );
}

/** New date and showroom, then a server-side availability check. */
function RescheduleDetails({
  booking,
  name,
  start,
  onAvailable,
  onFailure,
  onChangeBooking,
}: {
  booking: Booking;
  name: string;
  start: {date: string; city: ShowroomCity; fromCustomer: boolean};
  onAvailable: (date: string, city: ShowroomCity) => void;
  onFailure: (caught: unknown) => string;
  onChangeBooking?: () => void;
}) {
  const id = useId();
  const [openedOn] = useState(() => new Date());
  const {min, max} = bookableDateRange(openedOn);
  const [date, setDate] = useState(start.date);
  const [city, setCity] = useState<ShowroomCity>(start.city);
  const [error, setError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const autoChecked = useRef(false);

  const check = async (value: string, showroom: ShowroomCity) => {
    const problem = preferredDateProblem(value, new Date());
    if (problem) {
      setError(problem);
      return;
    }
    if (value === booking.preferred_date && showroom === booking.showroom_city) {
      setError('That is the date and showroom it already has. Pick a new one.');
      return;
    }
    setError(null);
    setIsChecking(true);
    try {
      const availability = await checkTestDriveAvailability({
        carId: booking.car_id,
        preferredDate: value,
        showroomCity: showroom,
        bookingId: booking.booking_id,
      });
      if (availability === 'available') onAvailable(value, showroom);
      else setError(AVAILABILITY_MESSAGES[availability]);
    } catch (caught) {
      setError(onFailure(caught));
    } finally {
      setIsChecking(false);
    }
  };

  // The customer already said when: check it straight away (once).
  const checkRef = useLatestRef(check);
  useEffect(() => {
    if (!start.fromCustomer || autoChecked.current) return;
    autoChecked.current = true;
    void checkRef.current(start.date, start.city);
  }, [start.fromCustomer, start.date, start.city, checkRef]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void check(date, city);
  };

  return (
    <PanelCard title="When would you like to come in instead?">
      <BookingLine booking={booking} name={name} />
      {onChangeBooking ? (
        <button
          type="button"
          onClick={onChangeBooking}
          className="mt-1 text-[12.5px] font-semibold text-ink-secondary underline underline-offset-2 hover:text-ink-primary"
        >
          A different test drive
        </button>
      ) : null}
      <form onSubmit={handleSubmit} noValidate>
        <FieldLabel htmlFor={`${id}-date`} className="mt-3">
          New date
        </FieldLabel>
        <input
          id={`${id}-date`}
          type="date"
          min={min}
          max={max}
          value={date}
          onChange={(event) => {
            const picked = fromDbDate(event.target.value);
            setDate(picked ? toDbDate(picked) : '');
            setError(null);
          }}
          disabled={isChecking}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-error`}
          className={`mt-1.5 ${fieldClass(error !== null)}`}
        />
        <FieldLabel id={`${id}-city`} className="mt-3">
          Showroom
        </FieldLabel>
        <ShowroomCityPicker
          labelId={`${id}-city`}
          value={city}
          onChange={(next) => {
            setCity(next);
            setError(null);
          }}
          disabled={isChecking}
        />
        <FormError id={`${id}-error`} message={error} spacing="mt-2.5" />
        <button
          type="submit"
          disabled={isChecking}
          className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-[14px] font-semibold text-white transition-all duration-150 hover:bg-brand/90 active:scale-[0.99] disabled:bg-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2"
        >
          {isChecking ? <Spinner className="h-4 w-4" /> : null}
          Check availability
        </button>
      </form>
    </PanelCard>
  );
}

/** Nothing changes until the customer presses the confirm button. */
function ConfirmCard({
  question,
  confirmLabel,
  cancelLabel,
  tone = 'brand',
  onConfirm,
  onBack,
}: {
  question: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: 'brand' | 'danger';
  /** Resolves to an error message, or null when done. */
  onConfirm: () => Promise<string | null>;
  onBack: () => void;
}) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const colours =
    tone === 'danger'
      ? 'bg-danger hover:bg-danger/90 focus-visible:ring-danger/40'
      : 'bg-brand hover:bg-brand/90 focus-visible:ring-brand/40';

  return (
    <PanelCard>
      <p className="text-[14.5px] font-medium leading-relaxed text-ink-primary">{question}</p>
      <FormError id={`${id}-error`} message={error} spacing="mt-2" />
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={isBusy}
          aria-describedby={`${id}-error`}
          onClick={async () => {
            setIsBusy(true);
            setError(null);
            const problem = await onConfirm();
            setIsBusy(false);
            if (problem) setError(problem);
          }}
          className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-semibold text-white transition-all duration-150 active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${colours}`}
        >
          {isBusy ? (
            <Spinner className="h-4 w-4" />
          ) : (
            <Check className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          )}
          {confirmLabel}
        </button>
        <SmallButton onClick={onBack} disabled={isBusy} className="h-10">
          {cancelLabel}
        </SmallButton>
      </div>
    </PanelCard>
  );
}

function PanelCard({title, children}: {title?: string; children: ReactNode}) {
  return (
    <section
      aria-label={title ?? 'Test drive'}
      className="rounded-2xl border border-border-hairline bg-white p-3.5"
    >
      {title ? (
        <p className="mb-2.5 text-[14.5px] font-semibold text-ink-primary">{title}</p>
      ) : null}
      {children}
    </section>
  );
}

function BookingLine({booking, name}: {booking: Booking; name: string}) {
  const status =
    booking.status === 'confirmed'
      ? null
      : booking.status === 'completed'
        ? 'Completed'
        : 'Cancelled';
  return (
    <div className="min-w-0">
      <p className="flex items-center justify-between gap-2 text-[14px] font-semibold text-ink-primary">
        <span className="truncate">{name}</span>
        {status ? (
          <span className="shrink-0 rounded-full bg-surface-pill px-2 py-0.5 text-[11px] font-semibold text-ink-secondary">
            {status}
          </span>
        ) : null}
      </p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-ink-secondary">
        <span className="flex items-center gap-1">
          <CalendarDays className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
          {formatBookingDate(booking.preferred_date)}
        </span>
        <span className="flex items-center gap-1">
          <MapPin className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
          {booking.showroom_city}
        </span>
      </p>
    </div>
  );
}

function SmallButton({
  children,
  onClick,
  disabled,
  tone = 'neutral',
  className = 'h-9',
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'neutral' | 'danger';
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex flex-1 items-center justify-center rounded-xl border border-border-subtle bg-white px-3 text-[13px] font-semibold transition-all duration-150 hover:border-border-hover active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25 ${
        tone === 'danger' ? 'text-danger' : 'text-ink-primary'
      } ${className}`}
    >
      {children}
    </button>
  );
}
