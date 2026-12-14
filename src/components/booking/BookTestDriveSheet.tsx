import {MapPin} from 'lucide-react';
import {useRef, useState, type FormEvent} from 'react';
import {useAuth} from '../../context/AuthContext';
import {useBookingMutations} from '../../hooks/useMyBookings';
import {
  BOOKING_FALLBACK_MESSAGE,
  SHOWROOM_CITIES,
  type Booking,
  type ShowroomCity,
} from '../../types/booking';
import type {Car} from '../../types/car';
import {userMessage} from '../../types/errors';
import {
  bookableDateRange,
  dbDateAfter,
  fromDbDate,
  isShowroomCity,
  preferredDateProblem,
  toDbDate,
} from '../../utils/bookingRules';
import {
  carFullName,
  carLocation,
  carTitle,
  formatPriceFull,
  formatPriceLakh,
} from '../../utils/carFormat';
import {CarImage} from '../cars/CarImage';
import {BottomSheet} from '../layout/BottomSheet';
import {PrimaryButton} from '../ui/Button';
import {BookingConfirmation} from './BookingConfirmation';
import {FieldLabel, FormError} from '../ui/Form';
import {fieldClass} from '../ui/styles';
import {ShowroomCityPicker} from './ShowroomCityPicker';

const ID_PREFIX = 'book-test-drive';
const TITLE_ID = `${ID_PREFIX}-title`;

interface BookTestDriveSheetProps {
  /** Kept while closing so the sheet can slide away with its content. */
  car: Car | null;
  isOpen: boolean;
  onClose: () => void;
  onShowMessage: (text: string, tone?: 'success') => void;
}

export function BookTestDriveSheet({car, isOpen, onClose, onShowMessage}: BookTestDriveSheetProps) {
  // The saved booking: the sheet then shows its confirmation and Booking ID.
  const [booked, setBooked] = useState<Booking | null>(null);
  return (
    <BottomSheet isOpen={isOpen && car !== null} onClose={onClose} labelledBy={TITLE_ID}>
      {car && booked ? (
        <div className="pt-3">
          <h2 id={TITLE_ID} className="sr-only">
            Test drive confirmed
          </h2>
          <BookingConfirmation booking={booked} carName={carFullName(car)} />
          <PrimaryButton type="button" onClick={onClose} className="mt-4">
            Done
          </PrimaryButton>
        </div>
      ) : car ? (
        <TestDriveForm
          car={car}
          idPrefix={ID_PREFIX}
          onBooked={(booking) => {
            setBooked(booking);
            onShowMessage('Test drive booked', 'success');
          }}
        />
      ) : null}
    </BottomSheet>
  );
}

/**
 * The test-drive booking form, used in the booking sheet and inside the Rizz
 * chat. Books with the signed-in user's own session (RLS checks it again).
 * Fields run top to bottom in the order people decide: which car (shown),
 * when, where, then who (prefilled from the account). No phone number: the
 * showroom reaches the customer through their account.
 */
export function TestDriveForm({
  car,
  idPrefix,
  onBooked,
  initialDate,
  initialCity,
  compact = false,
}: {
  car: Car;
  /** Keeps field ids unique when several forms are on screen. */
  idPrefix: string;
  /** Called with the saved booking (it has the Booking ID). */
  onBooked: (booking: Booking) => void;
  /** A date the customer already asked for (YYYY-MM-DD); ignored when not bookable. */
  initialDate?: string;
  initialCity?: ShowroomCity;
  /** Smaller and shorter, for use inside the chat (whose panel has its own title). */
  compact?: boolean;
}) {
  const ERROR_ID = `${idPrefix}-error`;
  const auth = useAuth();
  const {create} = useBookingMutations(auth.user?.id ?? null);
  const [name, setName] = useState(auth.user?.name ?? '');
  const [showroomCity, setShowroomCity] = useState<ShowroomCity>(
    initialCity ?? (isShowroomCity(car.city) ? car.city : SHOWROOM_CITIES[0]),
  );
  // The day the form opened: sets the earliest and latest dates on offer.
  const [openedOn] = useState(() => new Date());
  // The date they asked for when it is bookable, else tomorrow (same-day slots are rarely free).
  const [preferredDate, setPreferredDate] = useState<Date | null>(() =>
    fromDbDate(
      initialDate && !preferredDateProblem(initialDate, openedOn)
        ? initialDate
        : dbDateAfter(openedOn, 1),
    ),
  );
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  const {min: minDate, max: maxDate} = bookableDateRange(openedOn);
  const isBusy = create.isPending;
  const size = compact ? 'compact' : 'regular';
  const padding = compact ? 'w-full px-3' : 'w-full px-4';
  const groupGap = compact ? 'mt-3' : 'mt-4';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const dateValue = preferredDate ? toDbDate(preferredDate) : '';
    const dateProblem = preferredDateProblem(dateValue, new Date());
    if (dateProblem) {
      setError(dateProblem);
      dateRef.current?.focus();
      return;
    }
    if (!name.trim()) {
      setError('Enter your name.');
      nameRef.current?.focus();
      return;
    }
    setError(null);
    try {
      const booking = await create.mutateAsync({
        car_id: car.id,
        customer_name: name,
        customer_phone: '',
        showroom_city: showroomCity,
        preferred_date: dateValue,
      });
      onBooked(booking);
    } catch (caught) {
      setError(userMessage(caught, BOOKING_FALLBACK_MESSAGE));
    }
  };

  const invalid = (field: 'name' | 'date') =>
    error !== null &&
    ((field === 'name' && !name.trim()) || (field === 'date' && error.startsWith('Choose a date')));

  return (
    <form onSubmit={handleSubmit} noValidate className={compact ? 'pt-2' : 'pt-3'}>
      <h2
        id={`${idPrefix}-title`}
        className={
          compact ? 'sr-only' : 'text-[22px] font-semibold tracking-[-0.02em] text-ink-primary'
        }
      >
        Book a test drive
      </h2>

      {/* 1. The car: the same look as a car card, in one row. */}
      <div
        className={`flex items-center gap-3 rounded-2xl bg-surface-pill ${compact ? 'p-2' : 'mt-4 p-2.5'}`}
      >
        <CarImage
          src={car.image_url}
          alt={carFullName(car)}
          className={`shrink-0 rounded-xl ${compact ? 'h-11 w-11' : 'h-14 w-14'}`}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold tracking-[-0.01em] text-ink-primary">
            {carTitle(car)}
          </p>
          <p className="truncate text-[12px] text-ink-secondary">
            {[car.year ? String(car.year) : null, car.fuel_type, car.transmission]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {compact ? null : (
            <p className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] text-ink-secondary">
              <MapPin className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span className="truncate">{carLocation(car)}</span>
            </p>
          )}
        </div>
        <p
          className="shrink-0 self-start pr-1 pt-0.5 text-[13.5px] font-bold tabular-nums text-ink-primary"
          title={formatPriceFull(car.price_inr)}
        >
          {formatPriceLakh(car.price_inr)}
        </p>
      </div>

      {/* 2. When */}
      <FieldLabel htmlFor={`${idPrefix}-date`} className={groupGap}>
        Date
      </FieldLabel>
      <input
        id={`${idPrefix}-date`}
        ref={dateRef}
        name="preferred-date"
        type="date"
        min={minDate}
        max={maxDate}
        value={preferredDate ? toDbDate(preferredDate) : ''}
        onChange={(event) => setPreferredDate(fromDbDate(event.target.value))}
        disabled={isBusy}
        aria-invalid={invalid('date') || undefined}
        aria-describedby={ERROR_ID}
        className={`mt-1 block text-left ${fieldClass(invalid('date'), padding, size)}`}
      />

      {/* 3. Where */}
      <FieldLabel id={`${idPrefix}-city-label`} className={groupGap}>
        Showroom
      </FieldLabel>
      <ShowroomCityPicker
        labelId={`${idPrefix}-city-label`}
        value={showroomCity}
        onChange={setShowroomCity}
        disabled={isBusy}
        compact={compact}
      />

      {/* 4. Who: prefilled from the account. */}
      <FieldLabel htmlFor={`${idPrefix}-name`} className={groupGap}>
        Your name
      </FieldLabel>
      <input
        id={`${idPrefix}-name`}
        ref={nameRef}
        name="name"
        autoComplete="name"
        autoCapitalize="words"
        placeholder="Full name"
        maxLength={80}
        value={name}
        onChange={(event) => setName(event.target.value)}
        disabled={isBusy}
        aria-invalid={invalid('name') || undefined}
        aria-describedby={ERROR_ID}
        className={`mt-1 ${fieldClass(invalid('name'), padding, size)}`}
      />

      <FormError id={ERROR_ID} message={error} spacing={compact ? 'mt-2' : 'mt-3'} />

      <PrimaryButton isBusy={isBusy} size={size} className={compact ? 'mt-3.5' : 'mt-5'}>
        Confirm test drive
      </PrimaryButton>
      <p
        className={`text-center text-ink-secondary ${compact ? 'mt-2 text-[11.5px]' : 'mt-3 text-[12px] leading-relaxed'}`}
      >
        The showroom will contact you to confirm a time.
      </p>
    </form>
  );
}
