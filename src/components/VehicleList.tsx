import {ArrowUpDown, CarFront} from 'lucide-react';
import {useMemo, useRef, useState} from 'react';
import type {VehicleListing} from '../types/vehicle';
import {
  sortVehicles,
  VEHICLE_SORT_OPTIONS,
  type VehicleSortOption,
} from '../utils/sortVehicles';
import {SortSheet} from './SortSheet';
import {VehicleCard} from './VehicleCard';

interface VehicleListProps {
  vehicles: readonly VehicleListing[];
  /** Used in the empty state, e.g. "Panchkula". */
  placeName: string;
  sort: VehicleSortOption;
  onSortChange: (sort: VehicleSortOption) => void;
  savedWishlistIds: ReadonlySet<string>;
  onToggleWishlist: (vehicleId: string) => void;
}

const STAGGER_MS = 30;
const MAX_STAGGER_STEPS = 6;

/** Vertical list of full-width cards with a result count and a sort control. */
export function VehicleList({
  vehicles,
  placeName,
  sort,
  onSortChange,
  savedWishlistIds,
  onToggleWishlist,
}: VehicleListProps) {
  const [isSortOpen, setIsSortOpen] = useState(false);
  const sortButtonRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const sortedVehicles = useMemo(() => sortVehicles(vehicles, sort), [vehicles, sort]);
  const sortLabel =
    VEHICLE_SORT_OPTIONS.find((option) => option.value === sort)?.shortLabel ??
    'Recommended';

  const closeSort = () => {
    setIsSortOpen(false);
    sortButtonRef.current?.focus({preventScroll: true});
  };

  const handleSelectSort = (next: VehicleSortOption) => {
    closeSort();
    if (next === sort) {
      return;
    }
    onSortChange(next);
    // Show the new order from its first result.
    const scroller = rootRef.current?.closest<HTMLElement>('[data-scroll-container]');
    scroller?.scrollTo({top: 0, behavior: 'smooth'});
  };

  if (vehicles.length === 0) {
    return (
      <div className="flex flex-col items-center px-8 py-16 text-center">
        <div
          aria-hidden="true"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-pill text-ink-primary"
        >
          <CarFront className="h-6 w-6" strokeWidth={1.75} />
        </div>
        <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink-primary">
          No cars in {placeName} right now
        </h2>
        <p className="mt-1.5 max-w-[270px] text-[14px] leading-relaxed text-ink-secondary">
          New cars are added regularly. Check another city in the meantime.
        </p>
      </div>
    );
  }

  return (
    <div ref={rootRef}>
      <div className="flex items-center justify-between gap-3 px-4 pb-3">
        <p className="text-[13.5px] font-medium text-ink-secondary" aria-live="polite">
          {vehicles.length} {vehicles.length === 1 ? 'car' : 'cars'} for sale
        </p>
        <button
          ref={sortButtonRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={isSortOpen}
          onClick={() => setIsSortOpen(true)}
          className={`flex min-h-[40px] max-w-[62%] items-center gap-1.5 rounded-full border px-3.5 text-[13px] leading-none transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25 ${
            sort === 'recommended'
              ? 'border-border-subtle bg-white font-medium text-ink-primary hover:border-[#b0b0b0]'
              : 'border-brand/40 bg-brand/[0.07] font-semibold text-brand'
          }`}
        >
          <ArrowUpDown className="h-[14px] w-[14px] shrink-0" strokeWidth={2.2} aria-hidden="true" />
          <span className="truncate">
            <span className="sr-only">Sort: </span>
            {sort === 'recommended' ? 'Sort' : sortLabel}
          </span>
        </button>
      </div>

      {/* Keyed by sort so the cards gently re-enter in their new order. */}
      <ul key={sort} className="flex flex-col gap-7 px-4">
        {sortedVehicles.map((vehicle, index) => (
          <li
            key={vehicle.id}
            className="animate-fade-up"
            style={{animationDelay: `${Math.min(index, MAX_STAGGER_STEPS) * STAGGER_MS}ms`}}
          >
            <VehicleCard
              vehicle={vehicle}
              layout="list"
              isWishlisted={savedWishlistIds.has(vehicle.id)}
              onToggleWishlist={onToggleWishlist}
            />
          </li>
        ))}
      </ul>

      <SortSheet
        isOpen={isSortOpen}
        value={sort}
        onSelect={handleSelectSort}
        onClose={closeSort}
      />
    </div>
  );
}
