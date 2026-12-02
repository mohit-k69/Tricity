import {ArrowRight} from 'lucide-react';
import {useLayoutEffect, useRef} from 'react';
import type {VehicleListing} from '../types/vehicle';
import {VehicleCard} from './VehicleCard';

interface LocationCarSectionProps {
  title: string;
  vehicles: readonly VehicleListing[];
  savedWishlistIds: ReadonlySet<string>;
  onToggleWishlist: (vehicleId: string) => void;
  /** Opens the full list for this city. */
  onSeeAll: () => void;
  savedScrollLeft?: number;
  onScrollPositionChange?: (scrollLeft: number) => void;
}

export function LocationCarSection({
  title,
  vehicles,
  savedWishlistIds,
  onToggleWishlist,
  onSeeAll,
  savedScrollLeft = 0,
  onScrollPositionChange,
}: LocationCarSectionProps) {
  const carouselRef = useRef<HTMLDivElement>(null);
  const initialScrollLeftRef = useRef(savedScrollLeft);

  // Restore the sideways position after a location filter change remounts the section.
  useLayoutEffect(() => {
    const container = carouselRef.current;
    const targetScrollLeft = initialScrollLeftRef.current;
    if (!container || targetScrollLeft <= 0) {
      return;
    }
    const previousBehavior = container.style.scrollBehavior;
    container.style.scrollBehavior = 'auto';
    container.scrollLeft = targetScrollLeft;
    container.style.scrollBehavior = previousBehavior;
  }, []);

  return (
    <section aria-label={title} className="w-full">
      {/* The whole heading row opens the city list, not just the small arrow. */}
      <button
        type="button"
        onClick={onSeeAll}
        aria-label={`See all ${vehicles.length} ${title.toLowerCase()}`}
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

      {/* Independent horizontal single-row carousel with gentle proximity snap */}
      <div
        ref={carouselRef}
        role="region"
        aria-label={`${title} carousel`}
        onScroll={(event) => onScrollPositionChange?.(event.currentTarget.scrollLeft)}
        className="carousel-touch no-scrollbar flex flex-nowrap gap-3 overflow-x-auto overscroll-x-contain scroll-smooth snap-x snap-proximity scroll-pl-4 px-4 pb-1"
      >
        {vehicles.map((vehicle) => (
          <VehicleCard
            key={vehicle.id}
            vehicle={vehicle}
            isWishlisted={savedWishlistIds.has(vehicle.id)}
            onToggleWishlist={onToggleWishlist}
          />
        ))}
      </div>
    </section>
  );
}
