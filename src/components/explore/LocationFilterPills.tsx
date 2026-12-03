import type {CarCityFilter} from '../../types/car';
import {LOCATION_FILTERS} from '../../types/explore';

interface LocationFilterPillsProps {
  selected: CarCityFilter;
  onSelect: (location: CarCityFilter) => void;
}

export function LocationFilterPills({selected, onSelect}: LocationFilterPillsProps) {
  return (
    <div
      role="group"
      aria-label="Filter by location"
      className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5"
    >
      {LOCATION_FILTERS.map((location) => {
        const isSelected = selected === location;
        return (
          <button
            key={location}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(location)}
            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-full border px-3.5 py-2 text-[13.5px] leading-none transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25 min-[390px]:px-4 ${
              isSelected
                ? 'border-border-selected bg-surface-pill font-semibold text-ink-primary'
                : 'border-border-subtle bg-white font-medium text-ink-muted hover:border-border-hover hover:text-ink-primary'
            }`}
          >
            {location}
          </button>
        );
      })}
    </div>
  );
}
