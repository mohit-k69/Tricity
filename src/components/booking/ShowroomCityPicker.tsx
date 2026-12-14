import {SHOWROOM_CITIES, type ShowroomCity} from '../../types/booking';

/** Three-way showroom choice, styled like the city filter pills. */
export function ShowroomCityPicker({
  value,
  onChange,
  disabled,
  labelId,
  compact = false,
}: {
  value: ShowroomCity;
  onChange: (city: ShowroomCity) => void;
  disabled?: boolean;
  labelId: string;
  compact?: boolean;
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
            className={`${compact ? 'min-h-9' : 'min-h-[44px]'} min-w-0 flex-1 truncate rounded-full border px-2 text-[13.5px] leading-none transition-all duration-150 active:scale-[0.97] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25 ${
              isSelected
                ? compact
                  ? 'border-brand/40 bg-brand/10 font-semibold text-brand'
                  : 'border-border-selected bg-surface-pill font-semibold text-ink-primary'
                : 'border-border-subtle bg-white font-medium text-ink-muted hover:border-border-hover hover:text-ink-primary'
            }`}
          >
            {city}
          </button>
        );
      })}
    </div>
  );
}
