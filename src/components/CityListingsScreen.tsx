import {forwardRef} from 'react';
import {useScrolled} from '../hooks/useScrolled';
import type {VehicleListing} from '../types/vehicle';
import {BackHeader} from './BackHeader';
import {VehicleCard} from './VehicleCard';

interface CityListingsScreenProps {
  title: string;
  vehicles: readonly VehicleListing[];
  savedWishlistIds: ReadonlySet<string>;
  onToggleWishlist: (vehicleId: string) => void;
  onBack: () => void;
}

/** Every listing for one city, as a single vertical list. */
export const CityListingsScreen = forwardRef<HTMLDivElement, CityListingsScreenProps>(
  function CityListingsScreen(
    {title, vehicles, savedWishlistIds, onToggleWishlist, onBack},
    scrollRef,
  ) {
    const {isScrolled, onScroll} = useScrolled();

    return (
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="h-full overflow-y-auto overscroll-y-contain bg-white"
      >
        <BackHeader
          title={title}
          subtitle={`${vehicles.length} ${vehicles.length === 1 ? 'car' : 'cars'} for sale`}
          onBack={onBack}
          isScrolled={isScrolled}
        />
        <main aria-label={title} className="px-4 pb-8 pt-2">
          <ul className="flex flex-col gap-7">
            {vehicles.map((vehicle) => (
              <li key={vehicle.id}>
                <VehicleCard
                  vehicle={vehicle}
                  layout="list"
                  isWishlisted={savedWishlistIds.has(vehicle.id)}
                  onToggleWishlist={onToggleWishlist}
                />
              </li>
            ))}
          </ul>
        </main>
      </div>
    );
  },
);
