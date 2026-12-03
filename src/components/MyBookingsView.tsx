import {
  ArrowLeft,
  CalendarDays,
  CalendarX2,
  CircleCheck,
  Loader2,
  MapPin,
  RotateCw,
} from 'lucide-react';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import type {CarSummary} from '../api/cars';
import {useAuth} from '../context/AuthContext';
import {useBookingMutations, useMyBookings} from '../hooks/useMyBookings';
import type {Booking, ShowroomCity} from '../types/booking';
import {dbDateAfter, fromDbDate, toDbDate} from '../utils/bookingRules';
import {carFullName} from '../utils/carFormat';
import {
  FieldLabel,
  formatBookingDate,
  FormError,
  INPUT_CLASS,
  ShowroomCityPicker,
  SubmitButton,
} from './BookingFields';
import {bookingErrorMessage, MAX_DAYS_AHEAD} from './BookTestDriveSheet';
import {CarImage} from './VehicleCard';

type ShowNotice = (text: string) => void;
type Mode = {bookingId: string; kind: 'reschedule' | 'cancel'} | null;

/** The signed-in user's test drives, shown inside the profile sheet. */
export function MyBookingsView({titleId, onBack}: {titleId: string; onBack: () => void}) {
  const auth = useAuth();
  const userId = auth.user?.id ?? null;
  const {data, isPending, isError, isFetching, refetch} = useMyBookings(userId);
  const [mode, setMode] = useState<Mode>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  // Inline confirmation: the app's toast sits underneath open sheets.
  const [notice, setNotice] = useState<{text: string; id: number} | null>(null);
  const showNotice: ShowNotice = (text) => setNotice({text, id: Date.now()});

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
      <button
        ref={backRef}
        type="button"
        onClick={onBack}
        className="-ml-2 flex min-h-[44px] items-center gap-1.5 rounded-full px-2 text-[13.5px] font-medium text-ink-secondary transition-colors hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
        Profile
      </button>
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
              <div className="h-14 w-14 shrink-0 rounded-xl bg-[#efefef]" />
              <div className="flex flex-1 flex-col gap-2 pt-1">
                <div className="h-[13px] w-[60%] rounded-full bg-[#e9e9e9]" />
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
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="mt-3 flex min-h-[40px] items-center gap-1.5 rounded-full border border-border-subtle bg-white px-4 text-[13.5px] font-semibold text-ink-primary transition-all duration-150 hover:border-[#b0b0b0] active:scale-[0.97] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
          >
            <RotateCw
              className={`h-[14px] w-[14px] ${isFetching ? 'animate-spin' : ''}`}
              strokeWidth={2.2}
              aria-hidden="true"
            />
            Try again
          </button>
        </div>
      ) : data.bookings.length === 0 ? (
        <div className="mt-6 flex flex-col items-center pb-4 text-center">
          <span
            aria-hidden="true"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-pill text-ink-primary"
          >
            <CalendarDays className="h-6 w-6" strokeWidth={1.75} />
          </span>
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

function StatusBadge({status}: {status: Booking['status']}) {
  return status === 'confirmed' ? (
    <span className="shrink-0 rounded-full bg-brand/[0.08] px-2 py-1 text-[11px] font-semibold leading-none text-brand">
      Confirmed
    </span>
  ) : (
    <span className="shrink-0 rounded-full bg-surface-pill px-2 py-1 text-[11px] font-semibold leading-none text-ink-secondary">
      Cancelled
    </span>
  );
}

function BookingItem({
  booking,
  car,
  mode,
  onModeChange,
  userId,
  onNotice,
}: {
  booking: Booking;
  car: CarSummary | null;
  mode: 'reschedule' | 'cancel' | null;
  onModeChange: (kind: 'reschedule' | 'cancel' | null) => void;
  userId: string | null;
  onNotice: ShowNotice;
}) {
  const {update, remove} = useBookingMutations(userId);
  const [error, setError] = useState<string | null>(null);
  const carName = car ? carFullName(car) : `Car ${booking.car_id}`;
  const errorId = `booking-${booking.booking_id}-error`;
  const isBusy = update.isPending || remove.isPending;
  const canReschedule = booking.status === 'confirmed';

  const handleCancel = async () => {
    setError(null);
    try {
      await remove.mutateAsync(booking.booking_id);
      onNotice(
        booking.status === 'confirmed' ? `Test drive for ${carName} cancelled` : 'Booking removed',
      );
    } catch (caught) {
      setError(bookingErrorMessage(caught));
    }
  };

  return (
    <li className="rounded-2xl border border-border-hairline p-3">
      <div className="flex gap-3">
        <CarImage
          src={car?.image_url ?? null}
          alt={carName}
          className="h-14 w-14 shrink-0 rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 truncate text-[14.5px] font-semibold tracking-[-0.01em] text-ink-primary">
              {carName}
            </p>
            <StatusBadge status={booking.status} />
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-secondary">
            <CalendarDays
              className="h-[13px] w-[13px] shrink-0"
              strokeWidth={2}
              aria-hidden="true"
            />
            {formatBookingDate(booking.preferred_date)}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-ink-secondary">
            <MapPin className="h-[13px] w-[13px] shrink-0" strokeWidth={2} aria-hidden="true" />
            {booking.showroom_city} showroom
          </p>
        </div>
      </div>

      {mode === 'reschedule' ? (
        <RescheduleForm
          booking={booking}
          isBusy={update.isPending}
          onCancel={() => onModeChange(null)}
          onSubmit={async (updates) => {
            try {
              await update.mutateAsync({bookingId: booking.booking_id, updates});
              onModeChange(null);
              onNotice(
                `Rescheduled to ${formatBookingDate(updates.preferred_date)}, ${updates.showroom_city}`,
              );
              return null;
            } catch (caught) {
              return bookingErrorMessage(caught);
            }
          }}
        />
      ) : mode === 'cancel' ? (
        <div className="mt-3 rounded-xl bg-[#c13515]/[0.05] p-3">
          <p className="text-[13.5px] font-medium text-ink-primary">
            {booking.status === 'confirmed' ? 'Cancel this test drive?' : 'Remove this booking?'}
          </p>
          <FormError id={errorId} message={error} />
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={handleCancel}
              disabled={isBusy}
              aria-describedby={errorId}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#c13515] text-[13.5px] font-semibold text-white transition-all duration-150 hover:bg-[#c13515]/90 active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c13515]/40 focus-visible:ring-offset-2"
            >
              {remove.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              {booking.status === 'confirmed' ? 'Yes, cancel' : 'Yes, remove'}
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                onModeChange(null);
              }}
              disabled={isBusy}
              className="flex h-10 flex-1 items-center justify-center rounded-xl border border-border-subtle bg-white text-[13.5px] font-semibold text-ink-primary transition-all duration-150 hover:border-[#b0b0b0] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
            >
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          {canReschedule ? (
            <button
              type="button"
              onClick={() => onModeChange('reschedule')}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-white text-[13.5px] font-semibold text-ink-primary transition-all duration-150 hover:border-[#b0b0b0] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
            >
              <CalendarDays className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              Reschedule
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setError(null);
              onModeChange('cancel');
            }}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-white text-[13.5px] font-semibold text-[#c13515] transition-all duration-150 hover:border-[#c13515]/40 hover:bg-[#c13515]/[0.04] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c13515]/30"
          >
            <CalendarX2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            {canReschedule ? 'Cancel' : 'Remove'}
          </button>
        </div>
      )}
    </li>
  );
}

function RescheduleForm({
  booking,
  isBusy,
  onCancel,
  onSubmit,
}: {
  booking: Booking;
  isBusy: boolean;
  onCancel: () => void;
  /** Resolves to an error message, or null on success. */
  onSubmit: (updates: {
    preferred_date: string;
    showroom_city: ShowroomCity;
  }) => Promise<string | null>;
}) {
  const today = new Date();
  const minDate = toDbDate(today);
  const maxDate = dbDateAfter(today, MAX_DAYS_AHEAD);
  const [date, setDate] = useState<Date | null>(() => {
    // Start from the booked day, or tomorrow when that day has passed.
    const booked =
      booking.preferred_date >= minDate ? booking.preferred_date : dbDateAfter(today, 1);
    return fromDbDate(booked);
  });
  const [city, setCity] = useState<ShowroomCity>(booking.showroom_city);
  const [error, setError] = useState<string | null>(null);
  const dateInputId = `reschedule-${booking.booking_id}-date`;
  const cityLabelId = `reschedule-${booking.booking_id}-city`;
  const errorId = `reschedule-${booking.booking_id}-error`;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const value = date ? toDbDate(date) : '';
    if (!value || value < minDate || value > maxDate) {
      setError(`Choose a date between today and the next ${MAX_DAYS_AHEAD} days.`);
      return;
    }
    if (value === booking.preferred_date && city === booking.showroom_city) {
      onCancel();
      return;
    }
    setError(await onSubmit({preferred_date: value, showroom_city: city}));
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-1 border-t border-border-hairline pt-1">
      <FieldLabel htmlFor={dateInputId}>New date</FieldLabel>
      <input
        id={dateInputId}
        type="date"
        min={minDate}
        max={maxDate}
        value={date ? toDbDate(date) : ''}
        onChange={(event) => setDate(fromDbDate(event.target.value))}
        disabled={isBusy}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className={`mt-1.5 ${INPUT_CLASS} ${error ? 'border-[#c13515]' : 'border-border-subtle'}`}
      />
      <FieldLabel id={cityLabelId}>Showroom</FieldLabel>
      <ShowroomCityPicker labelId={cityLabelId} value={city} onChange={setCity} disabled={isBusy} />
      <FormError id={errorId} message={error} />
      <SubmitButton isBusy={isBusy}>Save new date</SubmitButton>
      <button
        type="button"
        onClick={onCancel}
        disabled={isBusy}
        className="mt-2 flex h-11 w-full items-center justify-center rounded-2xl text-[14px] font-semibold text-ink-secondary transition-colors hover:text-ink-primary disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
      >
        Keep current date
      </button>
    </form>
  );
}
