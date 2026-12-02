import {ArrowRight} from 'lucide-react';
import {useLayoutEffect, useRef} from 'react';
import type {VehicleListing} from '../types/vehicle';
import {VehicleCard} from './VehicleCard';

interface LocationCarSectionProps {
  title: string;
  vehicles: readonly VehicleListing[];
  savedWishlistIds: ReadonlySet<string>;
  onToggleWishlist: (vehicleId: string) => void;
  savedScrollLeft?: number;
  onScrollPositionChange?: (scrollLeft: number) => void;
}

export function LocationCarSection({
  title,
  vehicles,
  savedWishlistIds,
  onToggleWishlist,
  savedScrollLeft = 0,
  onScrollPositionChange,
}: LocationCarSectionProps) {
  const carouselRef = useRef<HTMLDivElement>(null);
  const initialScrollLeftRef = useRef(savedScrollLeft);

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

  const handleAdvanceCarousel = () => {
    const container = carouselRef.current;
    if (!container) {
      return;
    }

    const firstCard = container.firstElementChild as HTMLElement | null;
    const computedGap =
      parseFloat(window.getComputedStyle(container).columnGap || '12') || 12;
    const step = firstCard
      ? firstCard.getBoundingClientRect().width + computedGap
      : 180;
    const maxScrollLeft = container.scrollWidth - container.clientWidth;

    if (container.scrollLeft >= maxScrollLeft - 2) {
      container.scrollTo({left: 0, behavior: 'smooth'});
    } else {
      container.scrollBy({left: step, behavior: 'smooth'});
    }
  };

  return (
    <section aria-label={title} className="w-full">
      {/* Section heading row */}
      <div className="mb-2.5 flex items-center justify-between px-4">
        <h2 className="text-[18px] font-semibold leading-snug tracking-[-0.015em] text-ink-primary">
          {title}
        </h2>

        <button
          type="button"
          aria-label={`Scroll ${title.toLowerCase()} forward`}
          onClick={handleAdvanceCarousel}
          className="-mr-2 flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-pill text-ink-primary transition-all duration-150 hover:bg-[#e8e8e8] active:scale-95">
            <ArrowRight className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
          </span>
        </button>
      </div>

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
