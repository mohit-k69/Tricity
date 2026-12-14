import {useState, type FormEvent} from 'react';
import type {Booking, ShowroomCity} from '../../types/booking';
import {
  bookableDateRange,
  dbDateAfter,
  fromDbDate,
  preferredDateProblem,
  toDbDate,
} from '../../utils/bookingRules';
import {PrimaryButton} from '../ui/Button';
import {FieldLabel, FormError} from '../ui/Form';
import {fieldClass} from '../ui/styles';
import {ShowroomCityPicker} from './ShowroomCityPicker';

export interface RescheduleUpdates {
  preferred_date: string;
  showroom_city: ShowroomCity;
}

/** Inline form under a booking for picking a new date and showroom. */
export function RescheduleForm({
  booking,
  isBusy,
  onCancel,
  onSubmit,
  initialDate,
  initialCity,
  keepLabel = 'Keep current date',
}: {
  booking: Booking;
  /** A new date the customer already asked for (YYYY-MM-DD); ignored when not bookable. */
  initialDate?: string;
  initialCity?: ShowroomCity;
  keepLabel?: string;
  isBusy: boolean;
  onCancel: () => void;
  /** Resolves to an error message, or null on success. */
  onSubmit: (updates: RescheduleUpdates) => Promise<string | null>;
}) {
  // The day the form opened: sets the earliest and latest dates on offer.
  const [openedOn] = useState(() => new Date());
  const {min: minDate, max: maxDate} = bookableDateRange(openedOn);
  const [date, setDate] = useState<Date | null>(() => {
    if (initialDate && !preferredDateProblem(initialDate, openedOn)) return fromDbDate(initialDate);
    // Start from the booked day, or tomorrow when that day has passed.
    const booked =
      booking.preferred_date >= minDate ? booking.preferred_date : dbDateAfter(openedOn, 1);
    return fromDbDate(booked);
  });
  const [city, setCity] = useState<ShowroomCity>(initialCity ?? booking.showroom_city);
  const [error, setError] = useState<string | null>(null);
  const dateInputId = `reschedule-${booking.booking_id}-date`;
  const cityLabelId = `reschedule-${booking.booking_id}-city`;
  const errorId = `reschedule-${booking.booking_id}-error`;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const value = date ? toDbDate(date) : '';
    const dateProblem = preferredDateProblem(value, new Date());
    if (dateProblem) {
      setError(dateProblem);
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
      <FieldLabel htmlFor={dateInputId} className="mt-4">
        New date
      </FieldLabel>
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
        className={`mt-1.5 ${fieldClass(error !== null)}`}
      />
      <FieldLabel id={cityLabelId} className="mt-4">
        Showroom
      </FieldLabel>
      <ShowroomCityPicker labelId={cityLabelId} value={city} onChange={setCity} disabled={isBusy} />
      <FormError id={errorId} message={error} />
      <PrimaryButton isBusy={isBusy} className="mt-5">
        Save new date
      </PrimaryButton>
      <button
        type="button"
        onClick={onCancel}
        disabled={isBusy}
        className="mt-2 flex h-11 w-full items-center justify-center rounded-2xl text-[14px] font-semibold text-ink-secondary transition-colors hover:text-ink-primary disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
      >
        {keepLabel}
      </button>
    </form>
  );
}
