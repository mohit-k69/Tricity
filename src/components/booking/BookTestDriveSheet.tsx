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
  isValidPhone,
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
  const [phone, setPhone] = useState('');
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
  const phoneRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  const {min: minDate, max: maxDate} = bookableDateRange(openedOn);
  const isBusy = create.isPending;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter your name.');
      nameRef.current?.focus();
      return;
    }
    if (!isValidPhone(phone)) {
      setError('Enter a valid phone number, like 98765 43210.');
      phoneRef.current?.focus();
      return;
    }
    const dateValue = preferredDate ? toDbDate(preferredDate) : '';
    const dateProblem = preferredDateProblem(dateValue, new Date());
    if (dateProblem) {
      setError(dateProblem);
      dateRef.current?.focus();
      return;
    }
    setError(null);
    try {
      const booking = await create.mutateAsync({
        car_id: car.id,
        customer_name: name,
        customer_phone: phone,
        showroom_city: showroomCity,
        preferred_date: dateValue,
      });
      onBooked(booking);
    } catch (caught) {
      setError(userMessage(caught, BOOKING_FALLBACK_MESSAGE));
    }
  };

  const invalid = (field: 'name' | 'phone' | 'date') =>
    error !== null &&
    ((field === 'name' && !name.trim()) ||
      (field === 'phone' && !isValidPhone(phone)) ||
      (field === 'date' && error.startsWith('Choose a date')));

  const size = compact ? 'compact' : 'regular';
  const gap = compact ? 'mt-2.5' : 'mt-4';
  const nameField = (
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
      className={`mt-1 ${fieldClass(invalid('name'), compact ? 'w-full px-3' : 'w-full px-4', size)}`}
    />
  );
  const phoneField = (
    <input
      id={`${idPrefix}-phone`}
      ref={phoneRef}
      name="tel"
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      placeholder="98765 43210"
      maxLength={20}
      value={phone}
      onChange={(event) => setPhone(event.target.value)}
      disabled={isBusy}
      aria-invalid={invalid('phone') || undefined}
      aria-describedby={ERROR_ID}
      className={`mt-1 ${fieldClass(invalid('phone'), compact ? 'w-full px-3' : 'w-full px-4', size)}`}
    />
  );

  return (
    <form onSubmit={handleSubmit} noValidate className={compact ? 'pt-1' : 'pt-3'}>
      <h2
        id={`${idPrefix}-title`}
        className={
          compact ? 'sr-only' : 'text-[22px] font-semibold tracking-[-0.02em] text-ink-primary'
        }
      >
        Book a test drive
      </h2>

      {compact ? (
        <p className="truncate text-[13px] text-ink-secondary">
          <span className="font-semibold text-ink-primary">{carTitle(car)}</span>
          {' · '}
          {formatPriceLakh(car.price_inr)}
        </p>
      ) : (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-surface-pill p-2.5">
          <CarImage
            src={car.image_url}
            alt={carFullName(car)}
            className="h-14 w-14 shrink-0 rounded-xl"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink-primary">
              {carTitle(car)}
            </p>
            <p className="truncate text-[12.5px] text-ink-secondary">
              {[car.variant, car.year ? String(car.year) : null].filter(Boolean).join(' · ')}
            </p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] text-ink-secondary">
              <MapPin className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span className="truncate">{carLocation(car)}</span>
            </p>
          </div>
          <p
            className="shrink-0 self-start pr-1 pt-0.5 text-[14px] font-bold tabular-nums text-ink-primary"
            title={formatPriceFull(car.price_inr)}
          >
            {formatPriceLakh(car.price_inr)}
          </p>
        </div>
      )}

      {compact ? (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div className="min-w-0">
            <FieldLabel htmlFor={`${idPrefix}-name`}>Your name</FieldLabel>
            {nameField}
          </div>
          <div className="min-w-0">
            <FieldLabel htmlFor={`${idPrefix}-phone`}>Phone</FieldLabel>
            {phoneField}
          </div>
        </div>
      ) : (
        <>
          <FieldLabel htmlFor={`${idPrefix}-name`} className="mt-4">
            Your name
          </FieldLabel>
          {nameField}
          <FieldLabel htmlFor={`${idPrefix}-phone`} className="mt-4">
            Phone number
          </FieldLabel>
          {phoneField}
        </>
      )}

      <FieldLabel id={`${idPrefix}-city-label`} className={gap}>
        Showroom
      </FieldLabel>
      <ShowroomCityPicker
        labelId={`${idPrefix}-city-label`}
        value={showroomCity}
        onChange={setShowroomCity}
        disabled={isBusy}
        compact={compact}
      />

      <FieldLabel htmlFor={`${idPrefix}-date`} className={gap}>
        Preferred date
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
        className={`mt-1 ${fieldClass(invalid('date'), compact ? 'w-full px-3' : 'w-full px-4', size)}`}
      />

      <FormError id={ERROR_ID} message={error} spacing={compact ? 'mt-2' : 'mt-3'} />

      <PrimaryButton isBusy={isBusy} size={size} className={compact ? 'mt-3' : 'mt-5'}>
        Confirm test drive
      </PrimaryButton>
      {compact ? null : (
        <p className="mt-3 text-center text-[12px] leading-relaxed text-ink-secondary">
          The showroom will call you to confirm a time. You can reschedule or cancel from your
          profile.
        </p>
      )}
    </form>
  );
}
