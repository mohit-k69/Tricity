import {forwardRef} from 'react';
import {useScrolled} from '../hooks/useScrolled';
import type {VehicleListing} from '../types/vehicle';
import type {VehicleSortOption} from '../utils/sortVehicles';
import {BackHeader} from './BackHeader';
import {VehicleList} from './VehicleList';

interface CityListingsScreenProps {
  title: string;
  /** City name for the empty state, e.g. "Panchkula". */
  placeName: string;
  vehicles: readonly VehicleListing[];
  sort: VehicleSortOption;
  onSortChange: (sort: VehicleSortOption) => void;
  savedWishlistIds: ReadonlySet<string>;
  onToggleWishlist: (vehicleId: string) => void;
  onBack: () => void;
}

/** Every listing for one city, as a single sortable vertical list. */
export const CityListingsScreen = forwardRef<HTMLDivElement, CityListingsScreenProps>(
  function CityListingsScreen(
    {title, placeName, vehicles, sort, onSortChange, savedWishlistIds, onToggleWishlist, onBack},
    scrollRef,
  ) {
    const {isScrolled, onScroll} = useScrolled();

    return (
      <div
        ref={scrollRef}
        data-scroll-container
        onScroll={onScroll}
        className="h-full overflow-y-auto overscroll-y-contain bg-white"
      >
        <BackHeader
          title={title}
          onBack={onBack}
          isScrolled={isScrolled}
        />
        <main aria-label={title} className="pb-8 pt-1">
          <VehicleList
            vehicles={vehicles}
            placeName={placeName}
            sort={sort}
            onSortChange={onSortChange}
            savedWishlistIds={savedWishlistIds}
            onToggleWishlist={onToggleWishlist}
          />
        </main>
      </div>
    );
  },
);
