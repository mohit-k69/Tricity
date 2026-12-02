import {LOCATION_FILTERS, type LocationFilter} from '../types/explore';

interface LocationFilterPillsProps {
  selected: LocationFilter;
  onSelect: (location: LocationFilter) => void;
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
            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-full border px-3.5 py-2 text-[13.5px] leading-none transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222222]/25 min-[390px]:px-4 ${
              isSelected
                ? 'border-[#d4d4d4] bg-[#f2f2f2] font-semibold text-[#222222]'
                : 'border-[#dddddd] bg-white font-medium text-[#484848] hover:border-[#b0b0b0] hover:text-[#222222]'
            }`}
          >
            {location}
          </button>
        );
      })}
    </div>
  );
}
