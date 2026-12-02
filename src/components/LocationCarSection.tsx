import {ArrowRight} from 'lucide-react';
import {useLayoutEffect, useRef} from 'react';
import type {VehicleListing} from '../types/vehicle';
import {VehicleCard} from './VehicleCard';

interface LocationCarSectionProps {
  title: string;
  vehicles: readonly VehicleListing[];
  savedWishlistIds: ReadonlySet<string>;
  onToggleWishlist: (vehicleId: string) => void;
  /** Collapsed: one sideways-scrolling row. Expanded: every listing in a 2-column grid. */
  isExpanded: boolean;
  onToggleExpanded: () => void;
  savedScrollLeft?: number;
  onScrollPositionChange?: (scrollLeft: number) => void;
}

/** Cap the stagger so long lists don't take ages to finish appearing. */
const STAGGER_MS = 35;
const MAX_STAGGER_STEPS = 8;

export function LocationCarSection({
  title,
  vehicles,
  savedWishlistIds,
  onToggleWishlist,
  isExpanded,
  onToggleExpanded,
  savedScrollLeft = 0,
  onScrollPositionChange,
}: LocationCarSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const savedScrollLeftRef = useRef(savedScrollLeft);
  savedScrollLeftRef.current = savedScrollLeft;

  // Restore the carousel's sideways position whenever it is (re)shown.
  useLayoutEffect(() => {
    const container = carouselRef.current;
    const targetScrollLeft = savedScrollLeftRef.current;
    if (isExpanded || !container || targetScrollLeft <= 0) {
      return;
    }

    const previousBehavior = container.style.scrollBehavior;
    container.style.scrollBehavior = 'auto';
    container.scrollLeft = targetScrollLeft;
    container.style.scrollBehavior = previousBehavior;
  }, [isExpanded]);

  const handleToggle = () => {
    const section = sectionRef.current;
    // Collapsing a long grid can leave the user far below the section;
    // bring its heading back into view so they don't lose their place.
    if (isExpanded && section && section.getBoundingClientRect().top < 0) {
      section.scrollIntoView({block: 'start'});
    }
    onToggleExpanded();
  };

  return (
    <section
      ref={sectionRef}
      aria-label={title}
      className="w-full scroll-mt-[calc(72px+env(safe-area-inset-top,0px))]"
    >
      {/* Section heading row */}
      <div className="mb-2.5 flex items-center justify-between px-4">
        <h2 className="text-[18px] font-semibold leading-snug tracking-[-0.015em] text-ink-primary">
          {title}
          {isExpanded ? (
            <span className="ml-1.5 text-[14px] font-medium text-ink-secondary">
              ({vehicles.length})
            </span>
          ) : null}
        </h2>

        <button
          type="button"
          aria-expanded={isExpanded}
          aria-label={
            isExpanded
              ? `Collapse ${title.toLowerCase()}`
              : `Show all ${title.toLowerCase()}`
          }
          onClick={handleToggle}
          className="-mr-2 flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
        >
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full text-ink-primary transition-all duration-200 active:scale-95 ${
              isExpanded
                ? 'bg-ink-primary text-white hover:bg-ink-primary/90'
                : 'bg-surface-pill hover:bg-[#e8e8e8]'
            }`}
          >
            <ArrowRight
              className={`h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isExpanded ? '-rotate-90' : 'rotate-0'
              }`}
              strokeWidth={2.25}
              aria-hidden="true"
            />
          </span>
        </button>
      </div>

      {isExpanded ? (
        <div className="grid grid-cols-2 gap-x-3.5 gap-y-5 px-4 pb-1">
          {vehicles.map((vehicle, index) => (
            <div
              key={vehicle.id}
              className="animate-fade-up min-w-0"
              style={{
                animationDelay: `${Math.min(index, MAX_STAGGER_STEPS) * STAGGER_MS}ms`,
              }}
            >
              <VehicleCard
                vehicle={vehicle}
                layout="grid"
                isWishlisted={savedWishlistIds.has(vehicle.id)}
                onToggleWishlist={onToggleWishlist}
              />
            </div>
          ))}
        </div>
      ) : (
        // Independent horizontal single-row carousel with gentle proximity snap
        <div
          ref={carouselRef}
          role="region"
          aria-label={`${title} carousel`}
          onScroll={(event) =>
            onScrollPositionChange?.(event.currentTarget.scrollLeft)
          }
          className="animate-fade-in carousel-touch no-scrollbar flex flex-nowrap gap-3 overflow-x-auto overscroll-x-contain scroll-smooth snap-x snap-proximity scroll-pl-4 px-4 pb-1"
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
      )}
    </section>
  );
}
