import {CalendarDays, CarFront, MapPin} from 'lucide-react';
import type {CarSummary} from '../../api/cars';
import type {Booking} from '../../types/booking';
import {daysUntilLabel, formatBookingDate} from '../../utils/bookingRules';
import {carYearTitle} from '../../utils/carFormat';
import {bookingReference} from '../../utils/chatBooking';
import {CarImage} from '../cars/CarImage';
import {CopyButton} from './BookingConfirmation';

/**
 * A booked test drive as a trip-style card: the car (with its photo when it
 * has one) and status, then date and showroom side by side, and the Booking
 * ID to quote. Read-only; the actions live with whoever shows the card.
 */
export function TestDriveCard({
  booking,
  car,
  today,
  className = '',
}: {
  booking: Booking;
  car: CarSummary | undefined;
  /** "Today" for the "In 8 days" line; passed in so a list agrees on one day. */
  today: Date;
  className?: string;
}) {
  const reference = bookingReference(booking.booking_id);
  const title = car ? carYearTitle(car) : `Car ${booking.car_id}`;
  const variant = car?.variant ?? null;
  const carName = variant ? `${title} ${variant}` : title;
  const photo = car?.image_url || null;
  const isCancelled = booking.status === 'cancelled';
  const soon = isCancelled ? null : daysUntilLabel(booking.preferred_date, today);

  const status = (
    <span
      className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-ink-primary ${
        photo ? 'bg-white/95 shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'bg-surface-pill'
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${isCancelled ? 'bg-ink-secondary' : 'bg-success'}`}
      />
      {isCancelled ? 'Cancelled' : 'Confirmed'}
    </span>
  );
  const heading = (
    <div className="min-w-0">
      <p className="text-[12px] font-medium text-ink-secondary">Test drive</p>
      <h4 className="mt-0.5 text-[16px] font-semibold leading-snug tracking-[-0.01em] text-ink-primary">
        {title}
      </h4>
      {variant ? <p className="text-[12.5px] text-ink-secondary">{variant}</p> : null}
    </div>
  );

  return (
    <article
      aria-label={`Test drive ${reference}, ${carName}`}
      className={`overflow-hidden rounded-2xl border border-border-hairline bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04),0_6px_16px_rgba(0,0,0,0.05)] ${className}`}
    >
      {photo ? (
        <div className="relative">
          <CarImage src={photo} alt={carName} className="h-32 w-full" />
          <div className="absolute left-3 top-3">{status}</div>
        </div>
      ) : null}

      <div className="px-4 pb-3.5 pt-3.5">
        {photo ? (
          heading
        ) : (
          // No photo yet: a compact header instead of an empty grey banner.
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand/[0.08] text-brand"
            >
              <CarFront className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">{heading}</div>
            {status}
          </div>
        )}

        <dl className="mt-3 grid grid-cols-2 border-y border-border-hairline py-3">
          <div className="min-w-0 pr-3">
            <dt className="flex items-center gap-1 text-[11.5px] font-medium text-ink-secondary">
              <CalendarDays className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              Date
            </dt>
            <dd className="mt-1 text-[14px] font-semibold leading-tight text-ink-primary">
              {formatBookingDate(booking.preferred_date)}
            </dd>
            {soon ? <dd className="mt-0.5 text-[12px] text-ink-secondary">{soon}</dd> : null}
          </div>
          <div className="min-w-0 border-l border-border-hairline pl-3">
            <dt className="flex items-center gap-1 text-[11.5px] font-medium text-ink-secondary">
              <MapPin className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              Showroom
            </dt>
            <dd className="mt-1 text-[14px] font-semibold leading-tight text-ink-primary">
              {booking.showroom_city}
            </dd>
            <dd className="mt-0.5 text-[12px] text-ink-secondary">Tricity AutoHub</dd>
          </div>
        </dl>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-secondary">
              Booking ID
            </p>
            <p className="font-mono text-[15px] font-semibold tracking-[0.04em] text-ink-primary">
              {reference}
            </p>
          </div>
          <CopyButton text={reference} />
        </div>
      </div>
    </article>
  );
}
