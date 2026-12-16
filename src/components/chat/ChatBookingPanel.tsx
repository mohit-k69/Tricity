import {CalendarCheck, CheckCircle2, Eye, EyeOff, Lock} from 'lucide-react';
import {useRef, useState, type FormEvent} from 'react';
import {useAuth, type AuthState} from '../../context/AuthContext';
import {useBookingMutations, useMyBookings} from '../../hooks/useMyBookings';
import {BOOKING_FALLBACK_MESSAGE, type Booking} from '../../types/booking';
import type {ChatBookingAction} from '../../types/chat';
import {userMessage} from '../../types/errors';
import {isValidEmail, validatePassword} from '../../utils/authValidation';
import {formatBookingDate} from '../../utils/bookingRules';
import {
  bookingCarName,
  bookingReference,
  findByReference,
  matchBooking,
  NEW_TEST_DRIVE_PROMPT,
  upcomingBookings,
} from '../../utils/chatBooking';
import {carFullName} from '../../utils/carFormat';
import {BookingConfirmation, type ConfirmationKind} from '../booking/BookingConfirmation';
import {TestDriveForm} from '../booking/BookTestDriveSheet';
import {RescheduleForm} from '../booking/RescheduleForm';
import {PrimaryButton} from '../ui/Button';
import {FormError} from '../ui/Form';
import {Spinner} from '../ui/Spinner';
import {fieldClass} from '../ui/styles';

type ShowMessage = (text: string, tone?: 'success') => void;

/** What the panel ended with: a receipt for a saved change, or a short note. */
type PanelResult =
  {kind: ConfirmationKind; booking: Booking; carName: string} | {kind: 'note'; text: string};

/** Done-callback shared by the booking and manage steps. */
type Finish = (result: PanelResult) => void;

const OUTCOME_LABELS: Record<ConfirmationKind, string> = {
  booked: 'Booking confirmed',
  rescheduled: 'Booking rescheduled',
  cancelled: 'Booking cancelled',
};

/** The history note Rizz gets, e.g. "Booking confirmed: Booking ID TD-1A2B3C4D, …". */
export function outcomeNote(kind: ConfirmationKind, booking: Booking, carName: string): string {
  return `${OUTCOME_LABELS[kind]}: Booking ID ${bookingReference(booking.booking_id)}, ${carName}, ${formatBookingDate(booking.preferred_date)}, ${booking.showroom_city} showroom`;
}

const PANEL_TITLES: Record<ChatBookingAction['type'], string> = {
  book: 'Book your test drive',
  reschedule: 'Reschedule your test drive',
  cancel: 'Cancel your test drive',
  view: 'Your test drives',
};

/** Small outlined action next to a booking in the list. */
const ROW_ACTION_BUTTON =
  'rounded-full border border-border-subtle px-2.5 py-1 text-[12px] font-semibold text-ink-primary transition-colors hover:border-border-hover hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25';

/** Text-style button that asks Rizz for a new test drive. */
const ASK_BUTTON =
  'mt-2.5 text-[13px] font-semibold text-brand transition-colors hover:text-brand/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 rounded';

const SECONDARY_BUTTON =
  'flex h-9 w-full items-center justify-center rounded-2xl text-[14px] font-semibold text-ink-secondary transition-colors hover:text-ink-primary disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25';

/**
 * Shown under a Rizz reply when the customer asks, in their own words, to
 * book, reschedule, cancel or see a test drive. Guests sign in here first.
 * Every change is made in the browser with the customer's own session (the
 * same calls as "My bookings"), so Rizz never sees the password or touches
 * anyone's bookings itself.
 */
export function ChatBookingPanel({
  action,
  panelId,
  onShowMessage,
  onAsk,
  onOutcome,
}: {
  action: ChatBookingAction;
  /** Unique per message, for field ids. */
  panelId: string;
  onShowMessage: ShowMessage;
  /** Sends a message to Rizz, e.g. to start a new booking. */
  onAsk: (text: string) => void;
  /** Tells the chat what happened, so Rizz knows the Booking ID later. */
  onOutcome: (outcome: string) => void;
}) {
  const auth = useAuth();
  const [result, setResult] = useState<PanelResult | null>(null);
  const titleId = `${panelId}-title`;

  const finish: Finish = (next) => {
    setResult(next);
    if (next.kind === 'note') {
      onShowMessage(next.text, 'success');
      return;
    }
    onShowMessage(`${OUTCOME_LABELS[next.kind]}`, 'success');
    onOutcome(outcomeNote(next.kind, next.booking, next.carName));
  };

  // A saved change ends as a receipt card in place of the panel.
  if (result && result.kind !== 'note') {
    return (
      <BookingConfirmation
        booking={result.booking}
        carName={result.carName}
        kind={result.kind}
        className="mt-3"
      />
    );
  }

  return (
    <section
      aria-labelledby={titleId}
      className="animate-fade-up mt-3 rounded-2xl border border-border-hairline bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
    >
      <h3
        id={titleId}
        className="flex items-center gap-2 text-[14px] font-semibold text-ink-primary"
      >
        <CalendarCheck className="h-4 w-4 text-brand" strokeWidth={2} aria-hidden="true" />
        {PANEL_TITLES[action.type]}
      </h3>

      {result ? (
        <p
          role="status"
          className="mt-2 flex items-start gap-2 text-[13.5px] leading-snug text-ink-primary"
        >
          <CheckCircle2
            className="mt-px h-4 w-4 shrink-0 text-success"
            strokeWidth={2}
            aria-hidden="true"
          />
          {result.text}
        </p>
      ) : !auth.isReady ? (
        <div className="mt-3 flex justify-center text-ink-secondary">
          <Spinner />
        </div>
      ) : !auth.user ? (
        <ChatSignIn auth={auth} idPrefix={panelId} />
      ) : action.type === 'book' && action.car ? (
        <TestDriveForm
          car={action.car}
          idPrefix={`${panelId}-book`}
          initialDate={action.preferredDate}
          initialCity={action.showroomCity}
          compact
          onBooked={(booking) =>
            finish({kind: 'booked', booking, carName: carFullName(action.car!)})
          }
        />
      ) : (
        <ManageBookings
          action={action}
          userId={auth.user.id}
          idPrefix={panelId}
          onAsk={onAsk}
          onDone={finish}
        />
      )}
    </section>
  );
}

/**
 * Email and password, right in the chat. The password goes only to Supabase
 * Auth over HTTPS: it is never sent to Rizz, never added to the conversation,
 * and cleared from memory after every attempt.
 */
function ChatSignIn({auth, idPrefix}: {auth: AuthState; idPrefix: string}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const errorId = `${idPrefix}-signin-error`;
  const noteId = `${idPrefix}-signin-note`;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!isValidEmail(email)) {
      setError('Enter a valid email address, like name@example.com.');
      emailRef.current?.focus();
      return;
    }
    const problem = validatePassword(password);
    if (problem) {
      setError(problem);
      passwordRef.current?.focus();
      return;
    }
    setError(null);
    setIsBusy(true);
    try {
      // On success the panel moves on to the booking step by itself.
      await auth.signInOrSignUp(email, password);
    } catch (caught) {
      setError(userMessage(caught));
      passwordRef.current?.focus();
    } finally {
      setPassword('');
      setIsPasswordVisible(false);
      setIsBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-0.5">
      <p className="text-[12.5px] leading-snug text-ink-secondary">
        Sign in to continue. New here? This creates your account.
      </p>

      <label htmlFor={`${idPrefix}-email`} className="sr-only">
        Email
      </label>
      <input
        id={`${idPrefix}-email`}
        ref={emailRef}
        name="email"
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="Email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        disabled={isBusy}
        aria-describedby={errorId}
        className={`mt-2 ${fieldClass(error !== null && !isValidEmail(email), 'w-full px-3', 'compact')}`}
      />

      <label htmlFor={`${idPrefix}-password`} className="sr-only">
        Password
      </label>
      <div className="relative mt-2">
        <input
          id={`${idPrefix}-password`}
          ref={passwordRef}
          name="password"
          type={isPasswordVisible ? 'text' : 'password'}
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={isBusy}
          aria-describedby={`${noteId} ${errorId}`}
          className={fieldClass(
            error !== null && isValidEmail(email),
            'w-full pl-3 pr-10',
            'compact',
          )}
        />
        <button
          type="button"
          onClick={() => setIsPasswordVisible((visible) => !visible)}
          aria-label={isPasswordVisible ? 'Hide password' : 'Show password'}
          aria-pressed={isPasswordVisible}
          className="absolute right-0.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-ink-secondary transition-colors hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
        >
          {isPasswordVisible ? (
            <EyeOff className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          )}
        </button>
      </div>

      <FormError id={errorId} message={error} spacing="mt-2" />
      <PrimaryButton isBusy={isBusy} size="compact" className="mt-2.5">
        Sign in and continue
      </PrimaryButton>
      <p
        id={noteId}
        className="mt-2 flex items-center justify-center gap-1 text-[11.5px] text-ink-secondary"
      >
        <Lock className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
        Secure sign-in. Rizz never sees your password.
      </p>
    </form>
  );
}

const refOf = (booking: Booking) => bookingReference(booking.booking_id);

/**
 * Reschedule, cancel or list the signed-in customer's own upcoming test
 * drives. The list ("view") offers Reschedule and Cancel on each one, and a
 * way to ask Rizz for a new test drive.
 */
function ManageBookings({
  action,
  userId,
  idPrefix,
  onAsk,
  onDone,
}: {
  action: ChatBookingAction;
  userId: string;
  idPrefix: string;
  onAsk: (text: string) => void;
  onDone: Finish;
}) {
  const {data, isPending, isError, refetch} = useMyBookings(userId);
  const {update} = useBookingMutations(userId);
  const [today] = useState(() => new Date());
  const [chosenId, setChosenId] = useState<string | null>(null);
  // Set when the customer picks Reschedule or Cancel from the list.
  const [listChoice, setListChoice] = useState<'reschedule' | 'cancel' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorId = `${idPrefix}-manage-error`;
  const type = listChoice ?? action.type;

  if (isPending) {
    return (
      <div className="mt-3 flex justify-center text-ink-secondary">
        <Spinner />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="mt-2 text-[13.5px] text-ink-secondary">
        <p>We couldn&rsquo;t load your test drives.</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-1 font-semibold text-brand"
        >
          Try again
        </button>
      </div>
    );
  }

  const upcoming = upcomingBookings(data.bookings, today);
  const carOf = (booking: Booking) => data.cars.get(booking.car_id);
  const label = (booking: Booking) =>
    `${bookingCarName(carOf(booking))} · ${formatBookingDate(booking.preferred_date)} · ${booking.showroom_city}`;

  // A Booking ID the customer quoted, looked up in their own bookings only.
  const quoted = findByReference(data.bookings, action.bookingRef);
  const quotedMissing = Boolean(action.bookingRef) && !quoted;

  if (quoted && type !== 'view' && quoted.status === 'cancelled') {
    return (
      <p className="mt-2 text-[13.5px] leading-snug text-ink-secondary">
        Booking {refOf(quoted)} for {bookingCarName(carOf(quoted))} is already cancelled.
      </p>
    );
  }

  const askForNewTestDrive = (
    <button type="button" onClick={() => onAsk(NEW_TEST_DRIVE_PROMPT)} className={ASK_BUTTON}>
      Book a new test drive
    </button>
  );

  if (upcoming.length === 0 && !quoted) {
    return (
      <div>
        <p className="mt-2 text-[13.5px] leading-snug text-ink-secondary">
          {quotedMissing
            ? `We couldn't find Booking ID ${action.bookingRef} in your account, and you have no upcoming test drives.`
            : "You don't have any upcoming test drives."}
        </p>
        {askForNewTestDrive}
      </div>
    );
  }

  if (type === 'view') {
    const shown = quoted ? [quoted] : upcoming;
    const isUpcoming = (booking: Booking) =>
      upcoming.some((item) => item.booking_id === booking.booking_id);
    const choose = (booking: Booking, choice: 'reschedule' | 'cancel') => {
      setError(null);
      setChosenId(booking.booking_id);
      setListChoice(choice);
    };
    return (
      <div>
        <ul className="mt-2 flex flex-col gap-2.5">
          {quotedMissing ? (
            <li className="text-[12.5px] text-ink-secondary">
              No booking {action.bookingRef} in your account. Your upcoming test drives:
            </li>
          ) : null}
          {shown.map((booking) => (
            <li key={booking.booking_id} className="text-[13px] leading-snug text-ink-primary">
              <span className="font-mono text-[12.5px] font-semibold">{refOf(booking)}</span>
              {' · '}
              {label(booking)}
              {booking.status === 'cancelled' ? ' · Cancelled' : ''}
              {isUpcoming(booking) ? (
                <span className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => choose(booking, 'reschedule')}
                    aria-label={`Reschedule ${refOf(booking)}`}
                    className={ROW_ACTION_BUTTON}
                  >
                    Reschedule
                  </button>
                  <button
                    type="button"
                    onClick={() => choose(booking, 'cancel')}
                    aria-label={`Cancel ${refOf(booking)}`}
                    className={ROW_ACTION_BUTTON}
                  >
                    Cancel
                  </button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        {askForNewTestDrive}
      </div>
    );
  }

  const selected =
    upcoming.find((booking) => booking.booking_id === chosenId) ??
    (chosenId === null
      ? (quoted ?? (quotedMissing ? null : matchBooking(upcoming, data.cars, action.bookingHint)))
      : null);

  if (!selected) {
    return (
      <fieldset className="mt-2">
        <legend className="text-[12.5px] text-ink-secondary">
          {quotedMissing
            ? `We couldn't find ${action.bookingRef} in your account. Which test drive?`
            : 'Which test drive?'}
        </legend>
        <div className="mt-2 flex flex-col gap-1.5">
          {upcoming.map((booking) => (
            <button
              key={booking.booking_id}
              type="button"
              onClick={() => setChosenId(booking.booking_id)}
              className="rounded-xl border border-border-subtle px-3 py-2 text-left text-[13px] text-ink-primary transition-colors hover:border-border-hover hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
            >
              <span className="font-mono text-[12px] font-semibold">{refOf(booking)}</span>
              {' · '}
              {label(booking)}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }

  const carName = bookingCarName(carOf(selected));
  // Picked from the list: "back" returns to it.
  const fromList = listChoice !== null;
  const backToList = () => {
    setError(null);
    setListChoice(null);
    setChosenId(null);
  };
  const canGoBack = fromList || upcoming.length > 1;
  const goBack = () => (fromList ? backToList() : setChosenId(''));
  const backLabel = fromList ? 'Back to your test drives' : 'Choose a different test drive';
  const heading = (
    <p className="mt-1.5 text-[13px] text-ink-primary">
      <span className="font-mono text-[12.5px] font-semibold">{refOf(selected)}</span>
      {' · '}
      {label(selected)}
    </p>
  );

  if (type === 'reschedule') {
    return (
      <div>
        {heading}
        <RescheduleForm
          booking={selected}
          isBusy={update.isPending}
          initialDate={fromList ? undefined : action.preferredDate}
          initialCity={fromList ? undefined : action.showroomCity}
          keepLabel={canGoBack ? backLabel : 'Keep current date'}
          onCancel={() =>
            canGoBack
              ? goBack()
              : onDone({kind: 'note', text: `Kept your test drive for ${carName} as it is.`})
          }
          onSubmit={async (updates) => {
            try {
              const booking = await update.mutateAsync({bookingId: selected.booking_id, updates});
              onDone({kind: 'rescheduled', booking, carName});
              return null;
            } catch (caught) {
              return userMessage(caught, BOOKING_FALLBACK_MESSAGE);
            }
          }}
        />
      </div>
    );
  }

  // Cancel: one clear confirmation, then the customer's own session cancels it.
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

  return (
    <div>
      {heading}
      <p className="mt-1 text-[13px] leading-snug text-ink-secondary">Cancel this test drive?</p>
      <FormError id={errorId} message={error} spacing="mt-2" />
      <PrimaryButton
        type="button"
        size="compact"
        isBusy={update.isPending}
        onClick={() => void handleCancel()}
        className="mt-2.5"
      >
        Yes, cancel it
      </PrimaryButton>
      <button
        type="button"
        disabled={update.isPending}
        onClick={() =>
          canGoBack
            ? goBack()
            : onDone({kind: 'note', text: `Kept your test drive for ${carName}.`})
        }
        className={`mt-1 ${SECONDARY_BUTTON}`}
      >
        {canGoBack ? backLabel : 'Keep it'}
      </button>
    </div>
  );
}
