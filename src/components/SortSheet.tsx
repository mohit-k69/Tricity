import {Check} from 'lucide-react';
import {useRef} from 'react';
import {VEHICLE_SORT_OPTIONS, type VehicleSortOption} from '../utils/sortVehicles';
import {BottomSheet} from './BottomSheet';

interface SortSheetProps {
  isOpen: boolean;
  value: VehicleSortOption;
  onSelect: (value: VehicleSortOption) => void;
  onClose: () => void;
}

/** Bottom sheet with the sort options. */
export function SortSheet({isOpen, value, onSelect, onClose}: SortSheetProps) {
  const selectedRef = useRef<HTMLButtonElement>(null);

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="sort-sheet-title"
      initialFocusRef={selectedRef}
    >
      <h2
        id="sort-sheet-title"
        className="mb-1 mt-4 px-1 text-[18px] font-semibold tracking-[-0.015em] text-ink-primary"
      >
        Sort by
      </h2>
      <div role="radiogroup" aria-labelledby="sort-sheet-title" className="flex flex-col">
        {VEHICLE_SORT_OPTIONS.map((option) => {
          const isSelected = option.value === value;
          return (
            <button
              key={option.value}
              ref={isSelected ? selectedRef : undefined}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelect(option.value)}
              className={`flex min-h-[52px] items-center justify-between rounded-xl px-1 text-left text-[15px] text-ink-primary transition-colors duration-150 hover:bg-surface-pill/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink-primary/25 ${
                isSelected ? 'font-semibold' : 'font-normal'
              }`}
            >
              {option.label}
              <span
                aria-hidden="true"
                className={`flex h-6 w-6 items-center justify-center rounded-full border transition-colors duration-150 ${
                  isSelected ? 'border-brand bg-brand text-white' : 'border-border-subtle'
                }`}
              >
                {isSelected ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
              </span>
            </button>
          );
        })}
      </div>
    </BottomSheet>
  );
}
