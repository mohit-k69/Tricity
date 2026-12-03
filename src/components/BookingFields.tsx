import {Loader2} from 'lucide-react';
import type {ReactNode} from 'react';
import {SHOWROOM_CITIES, type ShowroomCity} from '../types/booking';
import {fromDbDate} from '../utils/bookingRules';

export const INPUT_CLASS =
  'h-[52px] w-full rounded-2xl border bg-white px-4 text-[16px] text-ink-primary outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-secondary/80 focus:border-ink-primary focus:shadow-[0_0_0_3px_rgb(34_34_34/0.08)] disabled:opacity-60';

const DATE_LABEL = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** "Fri, 20 Dec 2026" for a YYYY-MM-DD value (the value itself if it can't be read). */
export function formatBookingDate(value: string): string {
  const date = fromDbDate(value);
  return date ? DATE_LABEL.format(date) : value;
}

/** Three-way showroom choice, styled like the city filter pills. */
export function ShowroomCityPicker({
  value,
  onChange,
  disabled,
  labelId,
}: {
  value: ShowroomCity;
  onChange: (city: ShowroomCity) => void;
  disabled?: boolean;
  labelId: string;
}) {
  return (
    <div role="radiogroup" aria-labelledby={labelId} className="mt-1.5 flex gap-2">
      {SHOWROOM_CITIES.map((city) => {
        const isSelected = city === value;
        return (
          <button
            key={city}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={disabled}
            onClick={() => onChange(city)}
            className={`min-h-[44px] min-w-0 flex-1 truncate rounded-full border px-2 text-[13.5px] leading-none transition-all duration-150 active:scale-[0.97] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25 ${
              isSelected
                ? 'border-[#d4d4d4] bg-surface-pill font-semibold text-ink-primary'
                : 'border-border-subtle bg-white font-medium text-[#484848] hover:border-[#b0b0b0] hover:text-ink-primary'
            }`}
          >
            {city}
          </button>
        );
      })}
    </div>
  );
}

export function FieldLabel({
  htmlFor,
  id,
  children,
}: {
  htmlFor?: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <label
      htmlFor={htmlFor}
      id={id}
      className="mt-4 block text-[13px] font-semibold text-ink-primary"
    >
      {children}
    </label>
  );
}

export function FormError({id, message}: {id: string; message: string | null}) {
  return (
    <p
      id={id}
      role="alert"
      className={`text-[13px] font-medium text-[#c13515] ${message ? 'mt-3' : 'sr-only'}`}
    >
      {message ?? ''}
    </p>
  );
}

export function SubmitButton({
  isBusy,
  disabled,
  children,
}: {
  isBusy: boolean;
  disabled?: boolean;
  children: string;
}) {
  return (
    <button
      type="submit"
      disabled={disabled || isBusy}
      className="mt-5 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-brand text-[15px] font-semibold text-white transition-all duration-150 hover:bg-brand/90 active:scale-[0.99] disabled:bg-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2"
    >
      {isBusy ? <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
