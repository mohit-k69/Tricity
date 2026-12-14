import {CalendarDays, CalendarX2, MapPin} from 'lucide-react';
import {useState} from 'react';
import type {CarSummary} from '../../api/cars';
import {useBookingMutations} from '../../hooks/useMyBookings';
import {BOOKING_FALLBACK_MESSAGE, type Booking} from '../../types/booking';
import {userMessage} from '../../types/errors';
import {formatBookingDate} from '../../utils/bookingRules';
import {carFullName} from '../../utils/carFormat';
import {bookingReference} from '../../utils/chatBooking';
import {CarImage} from '../cars/CarImage';
import {FormError} from '../ui/Form';
import {Spinner} from '../ui/Spinner';
import {RescheduleForm} from './RescheduleForm';

export type BookingAction = 'reschedule' | 'cancel';

/** One booking in "My bookings": details, then Reschedule / Cancel. */
export function BookingItem({
  booking,
  car,
  mode,
  onModeChange,
  userId,
  onNotice,
}: {
  booking: Booking;
  car: CarSummary | null;
  /** Which action's panel is open under this booking, if any. */
  mode: BookingAction | null;
  onModeChange: (kind: BookingAction | null) => void;
  userId: string | null;
  onNotice: (text: string) => void;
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
      setError(userMessage(caught, BOOKING_FALLBACK_MESSAGE));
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
          <p className="mt-0.5 font-mono text-[12px] font-semibold tracking-[0.03em] text-ink-secondary">
            Booking ID {bookingReference(booking.booking_id)}
          </p>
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
              return userMessage(caught, BOOKING_FALLBACK_MESSAGE);
            }
          }}
        />
      ) : mode === 'cancel' ? (
        <div className="mt-3 rounded-xl bg-danger/[0.05] p-3">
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
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-danger text-[13.5px] font-semibold text-white transition-all duration-150 hover:bg-danger/90 active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40 focus-visible:ring-offset-2"
            >
              {remove.isPending ? <Spinner className="h-4 w-4" /> : null}
              {booking.status === 'confirmed' ? 'Yes, cancel' : 'Yes, remove'}
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                onModeChange(null);
              }}
              disabled={isBusy}
              className="flex h-10 flex-1 items-center justify-center rounded-xl border border-border-subtle bg-white text-[13.5px] font-semibold text-ink-primary transition-all duration-150 hover:border-border-hover active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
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
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-white text-[13.5px] font-semibold text-ink-primary transition-all duration-150 hover:border-border-hover active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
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
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-white text-[13.5px] font-semibold text-danger transition-all duration-150 hover:border-danger/40 hover:bg-danger/[0.04] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/30"
          >
            <CalendarX2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            {canReschedule ? 'Cancel' : 'Remove'}
          </button>
        </div>
      )}
    </li>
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
