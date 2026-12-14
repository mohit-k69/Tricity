import {CalendarCheck, CheckCircle2, Eye, EyeOff, Lock} from 'lucide-react';
import {useRef, useState, type FormEvent} from 'react';
import {useAuth, type AuthState} from '../../context/AuthContext';
import {useBookingMutations, useMyBookings} from '../../hooks/useMyBookings';
import {BOOKING_FALLBACK_MESSAGE, type Booking} from '../../types/booking';
import type {ChatBookingAction} from '../../types/chat';
import {userMessage} from '../../types/errors';
import {isValidEmail, validatePassword} from '../../utils/authValidation';
import {formatBookingDate} from '../../utils/bookingRules';
import {bookingCarName, matchBooking, upcomingBookings} from '../../utils/chatBooking';
import {TestDriveForm} from '../booking/BookTestDriveSheet';
import {RescheduleForm} from '../booking/RescheduleForm';
import {PrimaryButton} from '../ui/Button';
import {FieldLabel, FormError} from '../ui/Form';
import {Spinner} from '../ui/Spinner';
import {fieldClass} from '../ui/styles';

type ShowMessage = (text: string, tone?: 'success') => void;

const PANEL_TITLES: Record<ChatBookingAction['type'], string> = {
  book: 'Book your test drive',
  reschedule: 'Reschedule your test drive',
  cancel: 'Cancel your test drive',
  view: 'Your test drives',
};

const SECONDARY_BUTTON =
  'flex h-11 w-full items-center justify-center rounded-2xl text-[14px] font-semibold text-ink-secondary transition-colors hover:text-ink-primary disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25';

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
}: {
  action: ChatBookingAction;
  /** Unique per message, for field ids. */
  panelId: string;
  onShowMessage: ShowMessage;
}) {
  const auth = useAuth();
  const [done, setDone] = useState<string | null>(null);
  const titleId = `${panelId}-title`;

  const finish = (text: string) => {
    setDone(text);
    onShowMessage(text, 'success');
  };

  return (
    <section
      aria-labelledby={titleId}
      className="animate-fade-up mt-3 rounded-2xl border border-border-hairline bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
    >
      <h3
        id={titleId}
        className="flex items-center gap-2 text-[14.5px] font-semibold text-ink-primary"
      >
        <CalendarCheck className="h-4 w-4 text-brand" strokeWidth={2} aria-hidden="true" />
        {PANEL_TITLES[action.type]}
      </h3>

      {done ? (
        <p
          role="status"
          className="mt-2.5 flex items-start gap-2 text-[13.5px] leading-snug text-ink-primary"
        >
          <CheckCircle2
            className="mt-px h-4 w-4 shrink-0 text-success"
            strokeWidth={2}
            aria-hidden="true"
          />
          {done}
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
          onBooked={(date) =>
            finish(
              `Test drive booked: ${bookingCarName(action.car)} on ${formatBookingDate(date)}.`,
            )
          }
        />
      ) : (
        <ManageBookings action={action} userId={auth.user.id} idPrefix={panelId} onDone={finish} />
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
    <form onSubmit={handleSubmit} noValidate className="mt-1">
      <p className="text-[13px] leading-snug text-ink-secondary">
        Sign in to continue. New here? This creates your account.
      </p>

      <FieldLabel htmlFor={`${idPrefix}-email`} className="mt-3">
        Email
      </FieldLabel>
      <input
        id={`${idPrefix}-email`}
        ref={emailRef}
        name="email"
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="name@example.com"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        disabled={isBusy}
        aria-describedby={errorId}
        className={`mt-1.5 ${fieldClass(error !== null && !isValidEmail(email))}`}
      />

      <FieldLabel htmlFor={`${idPrefix}-password`} className="mt-3">
        Password
      </FieldLabel>
      <div className="relative mt-1.5">
        <input
          id={`${idPrefix}-password`}
          ref={passwordRef}
          name="password"
          type={isPasswordVisible ? 'text' : 'password'}
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={isBusy}
          aria-describedby={`${noteId} ${errorId}`}
          className={fieldClass(error !== null && isValidEmail(email), 'w-full pl-4 pr-12')}
        />
        <button
          type="button"
          onClick={() => setIsPasswordVisible((visible) => !visible)}
          aria-label={isPasswordVisible ? 'Hide password' : 'Show password'}
          aria-pressed={isPasswordVisible}
          className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-ink-secondary transition-colors hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
        >
          {isPasswordVisible ? (
            <EyeOff className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Eye className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
          )}
        </button>
      </div>
      <p
        id={noteId}
        className="mt-2 flex items-start gap-1.5 text-[12px] leading-snug text-ink-secondary"
      >
        <Lock className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
        Your password goes only to our secure sign-in. Rizz never sees it, and it isn&rsquo;t saved
        in this chat.
      </p>

      <FormError id={errorId} message={error} />
      <PrimaryButton isBusy={isBusy} className="mt-4">
        Sign in and continue
      </PrimaryButton>
    </form>
  );
}

/** Reschedule, cancel or list the signed-in customer's own upcoming test drives. */
function ManageBookings({
  action,
  userId,
  idPrefix,
  onDone,
}: {
  action: ChatBookingAction;
  userId: string;
  idPrefix: string;
  onDone: (text: string) => void;
}) {
  const {data, isPending, isError, refetch} = useMyBookings(userId);
  const {update} = useBookingMutations(userId);
  const [today] = useState(() => new Date());
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorId = `${idPrefix}-manage-error`;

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

  if (upcoming.length === 0) {
    return (
      <p className="mt-2 text-[13.5px] leading-snug text-ink-secondary">
        You don&rsquo;t have any upcoming test drives. Tap Book Test Drive on a car to book one.
      </p>
    );
  }

  if (action.type === 'view') {
    return (
      <ul className="mt-2 flex flex-col gap-1.5">
        {upcoming.map((booking) => (
          <li key={booking.booking_id} className="text-[13.5px] text-ink-primary">
            {label(booking)}
          </li>
        ))}
      </ul>
    );
  }

  const selected =
    upcoming.find((booking) => booking.booking_id === chosenId) ??
    (chosenId === null ? matchBooking(upcoming, data.cars, action.bookingHint) : null);

  if (!selected) {
    return (
      <fieldset className="mt-2">
        <legend className="text-[13px] text-ink-secondary">Which test drive?</legend>
        <div className="mt-2 flex flex-col gap-2">
          {upcoming.map((booking) => (
            <button
              key={booking.booking_id}
              type="button"
              onClick={() => setChosenId(booking.booking_id)}
              className="rounded-2xl border border-border-subtle px-3.5 py-2.5 text-left text-[13.5px] text-ink-primary transition-colors hover:border-border-hover hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
            >
              {label(booking)}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }

  const carName = bookingCarName(carOf(selected));
  const canGoBack = upcoming.length > 1;

  if (action.type === 'reschedule') {
    return (
      <div className="mt-1">
        <p className="mt-1 text-[13.5px] text-ink-primary">{label(selected)}</p>
        <RescheduleForm
          booking={selected}
          isBusy={update.isPending}
          initialDate={action.preferredDate}
          initialCity={action.showroomCity}
          keepLabel={canGoBack ? 'Choose a different test drive' : 'Keep current date'}
          onCancel={() =>
            canGoBack ? setChosenId('') : onDone(`Kept your test drive for ${carName} as it is.`)
          }
          onSubmit={async (updates) => {
            try {
              await update.mutateAsync({bookingId: selected.booking_id, updates});
              onDone(
                `Rescheduled: ${carName} on ${formatBookingDate(updates.preferred_date)} at ${updates.showroom_city}.`,
              );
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
      await update.mutateAsync({bookingId: selected.booking_id, updates: {status: 'cancelled'}});
      onDone(
        `Cancelled your test drive for ${carName} on ${formatBookingDate(selected.preferred_date)}.`,
      );
    } catch (caught) {
      setError(userMessage(caught, BOOKING_FALLBACK_MESSAGE));
    }
  };

  return (
    <div className="mt-2">
      <p className="text-[13.5px] leading-snug text-ink-primary">
        Cancel your test drive for <strong className="font-semibold">{carName}</strong> on{' '}
        {formatBookingDate(selected.preferred_date)} at {selected.showroom_city}?
      </p>
      <FormError id={errorId} message={error} />
      <PrimaryButton
        type="button"
        isBusy={update.isPending}
        onClick={() => void handleCancel()}
        className="mt-3"
      >
        Yes, cancel it
      </PrimaryButton>
      <button
        type="button"
        disabled={update.isPending}
        onClick={() =>
          canGoBack ? setChosenId('') : onDone(`Kept your test drive for ${carName}.`)
        }
        className={`mt-2 ${SECONDARY_BUTTON}`}
      >
        {canGoBack ? 'Choose a different test drive' : 'Keep it'}
      </button>
    </div>
  );
}
