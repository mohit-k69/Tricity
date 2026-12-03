import {MapPin} from 'lucide-react';
import {useRef, useState, type FormEvent} from 'react';
import {useAuth} from '../../context/AuthContext';
import {useBookingMutations} from '../../hooks/useMyBookings';
import {BOOKING_FALLBACK_MESSAGE, SHOWROOM_CITIES, type ShowroomCity} from '../../types/booking';
import type {Car} from '../../types/car';
import {userMessage} from '../../types/errors';
import {
  bookableDateRange,
  dbDateAfter,
  formatBookingDate,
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
import {FieldLabel, FormError} from '../ui/Form';
import {fieldClass} from '../ui/styles';
import {ShowroomCityPicker} from './ShowroomCityPicker';

const TITLE_ID = 'book-test-drive-title';
const ERROR_ID = 'book-test-drive-error';

interface BookTestDriveSheetProps {
  /** Kept while closing so the sheet can slide away with its content. */
  car: Car | null;
  isOpen: boolean;
  onClose: () => void;
  onShowMessage: (text: string, tone?: 'success') => void;
}

export function BookTestDriveSheet({car, isOpen, onClose, onShowMessage}: BookTestDriveSheetProps) {
  return (
    <BottomSheet isOpen={isOpen && car !== null} onClose={onClose} labelledBy={TITLE_ID}>
      {car ? <BookingForm car={car} onClose={onClose} onShowMessage={onShowMessage} /> : null}
    </BottomSheet>
  );
}

function BookingForm({
  car,
  onClose,
  onShowMessage,
}: {
  car: Car;
  onClose: () => void;
  onShowMessage: BookTestDriveSheetProps['onShowMessage'];
}) {
  const auth = useAuth();
  const {create} = useBookingMutations(auth.user?.id ?? null);
  const [name, setName] = useState(auth.user?.name ?? '');
  const [phone, setPhone] = useState('');
  const [showroomCity, setShowroomCity] = useState<ShowroomCity>(
    isShowroomCity(car.city) ? car.city : SHOWROOM_CITIES[0],
  );
  // The day the form opened: sets the earliest and latest dates on offer.
  const [openedOn] = useState(() => new Date());
  // Tomorrow by default: same-day slots are rarely free.
  const [preferredDate, setPreferredDate] = useState<Date | null>(() =>
    fromDbDate(dbDateAfter(openedOn, 1)),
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
      await create.mutateAsync({
        car_id: car.id,
        customer_name: name,
        customer_phone: phone,
        showroom_city: showroomCity,
        preferred_date: dateValue,
      });
      onClose();
      onShowMessage(`Test drive booked for ${formatBookingDate(dateValue)}`, 'success');
    } catch (caught) {
      setError(userMessage(caught, BOOKING_FALLBACK_MESSAGE));
    }
  };

  const invalid = (field: 'name' | 'phone' | 'date') =>
    error !== null &&
    ((field === 'name' && !name.trim()) ||
      (field === 'phone' && !isValidPhone(phone)) ||
      (field === 'date' && error.startsWith('Choose a date')));

  return (
    <form onSubmit={handleSubmit} noValidate className="pt-3">
      <h2 id={TITLE_ID} className="text-[22px] font-semibold tracking-[-0.02em] text-ink-primary">
        Book a test drive
      </h2>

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

      <FieldLabel htmlFor="booking-name" className="mt-4">
        Your name
      </FieldLabel>
      <input
        id="booking-name"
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
        className={`mt-1.5 ${fieldClass(invalid('name'))}`}
      />

      <FieldLabel htmlFor="booking-phone" className="mt-4">
        Phone number
      </FieldLabel>
      <input
        id="booking-phone"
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
        className={`mt-1.5 ${fieldClass(invalid('phone'))}`}
      />

      <FieldLabel id="booking-city-label" className="mt-4">
        Showroom
      </FieldLabel>
      <ShowroomCityPicker
        labelId="booking-city-label"
        value={showroomCity}
        onChange={setShowroomCity}
        disabled={isBusy}
      />

      <FieldLabel htmlFor="booking-date" className="mt-4">
        Preferred date
      </FieldLabel>
      <input
        id="booking-date"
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
        className={`mt-1.5 ${fieldClass(invalid('date'))}`}
      />

      <FormError id={ERROR_ID} message={error} />

      <PrimaryButton isBusy={isBusy} className="mt-5">
        Confirm test drive
      </PrimaryButton>
      <p className="mt-3 text-center text-[12px] leading-relaxed text-ink-secondary">
        The showroom will call you to confirm a time. You can reschedule or cancel from your
        profile.
      </p>
    </form>
  );
}
