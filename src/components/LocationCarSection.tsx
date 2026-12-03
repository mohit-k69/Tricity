import {ArrowRight} from 'lucide-react';
import {useLayoutEffect, useRef} from 'react';
import {useCars} from '../hooks/useCars';
import {cardEnterDelay} from '../utils/listMotion';
import type {Car, CarCity} from '../types/car';
import {InventoryEmpty, InventoryError} from './InventoryStates';
import {VehicleCard} from './VehicleCard';
import {VehicleCardSkeleton} from './VehicleCardSkeleton';

/** Newest cars shown in each city's row; "See all" opens the full, paginated list. */
const CAROUSEL_SIZE = 10;
const SKELETON_COUNT = 3;

interface LocationCarSectionProps {
  city: CarCity;
  title: string;
  /** Opens the full list for this city. */
  onSeeAll: () => void;
  onBookTestDrive: (car: Car) => void;
  /** Position of this row on the page (0 = top), so rows fade in top to bottom. */
  rowIndex?: number;
  savedScrollLeft?: number;
  onScrollPositionChange?: (scrollLeft: number) => void;
}

export function LocationCarSection({
  city,
  title,
  onSeeAll,
  onBookTestDrive,
  rowIndex = 0,
  savedScrollLeft = 0,
  onScrollPositionChange,
}: LocationCarSectionProps) {
  const carouselRef = useRef<HTMLDivElement>(null);
  const initialScrollLeftRef = useRef(savedScrollLeft);
  const {data, isPending, isError, isFetching, refetch} = useCars({
    city,
    page: 0,
    pageSize: CAROUSEL_SIZE,
  });
  const cars = data?.cars ?? [];
  const hasCars = cars.length > 0;

  // Restore the sideways position (once the cards exist) after a location filter change remounts the section.
  useLayoutEffect(() => {
    const container = carouselRef.current;
    const targetScrollLeft = initialScrollLeftRef.current;
    if (!container || !hasCars || targetScrollLeft <= 0) {
      return;
    }
    initialScrollLeftRef.current = 0;
    const previousBehavior = container.style.scrollBehavior;
    container.style.scrollBehavior = 'auto';
    container.scrollLeft = targetScrollLeft;
    container.style.scrollBehavior = previousBehavior;
  }, [hasCars]);

  const total = data?.total ?? 0;

  return (
    <section aria-label={title} aria-busy={isPending} className="w-full">
      {/* The whole heading row opens the city list, not just the small arrow. */}
      <button
        type="button"
        onClick={onSeeAll}
        aria-label={
          data ? `See all ${total} ${title.toLowerCase()}` : `See all ${title.toLowerCase()}`
        }
        className="group mb-1 flex min-h-[48px] w-full items-center justify-between px-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink-primary/25"
      >
        <h2 className="text-[18px] font-semibold leading-snug tracking-[-0.015em] text-ink-primary">
          {title}
        </h2>
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-pill text-ink-primary transition-all duration-150 group-hover:bg-[#e8e8e8] group-active:scale-95"
        >
          <ArrowRight
            className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
            strokeWidth={2.25}
          />
        </span>
      </button>

      {isPending ? (
        <div className="no-scrollbar flex flex-nowrap gap-3 overflow-hidden px-4 pb-1">
          <span className="sr-only">Loading {title.toLowerCase()}</span>
          {Array.from({length: SKELETON_COUNT}, (_, index) => (
            <VehicleCardSkeleton key={index} />
          ))}
        </div>
      ) : isError && !hasCars ? (
        <InventoryError compact onRetry={() => void refetch()} isRetrying={isFetching} />
      ) : !hasCars ? (
        <InventoryEmpty compact placeName={city} />
      ) : (
        // Independent horizontal single-row carousel with gentle proximity snap
        <div
          ref={carouselRef}
          role="region"
          aria-label={`${title} carousel`}
          onScroll={(event) => onScrollPositionChange?.(event.currentTarget.scrollLeft)}
          className="carousel-touch no-scrollbar flex flex-nowrap gap-3 overflow-x-auto overscroll-x-contain scroll-smooth snap-x snap-proximity scroll-pl-4 px-4 pb-1"
        >
          {cars.map((car, index) => (
            <VehicleCard
              key={car.id}
              car={car}
              onBookTestDrive={onBookTestDrive}
              // Rows lower on the page start a little later; each row's cards follow left to right.
              className="animate-card-enter"
              style={{animationDelay: `${cardEnterDelay(rowIndex * 2 + index)}ms`}}
            />
          ))}
        </div>
      )}
    </section>
  );
}
