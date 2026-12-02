import {Heart} from 'lucide-react';
import {useMemo} from 'react';
import type {WishlistCategoryFilter} from '../types/explore';
import type {VehicleListing} from '../types/vehicle';
import {
  getCategoryEmptyHeading,
  groupWishlistVehicles,
  resolveCategoryAfterRemoval,
} from '../utils/wishlistHelpers';
import {WishlistCategoryFilterPills} from './WishlistCategoryFilterPills';
import {WishlistVehicleCard} from './WishlistVehicleCard';

interface WishlistScreenProps {
  savedVehicles: readonly VehicleListing[];
  selectedCategory: WishlistCategoryFilter;
  onSelectCategory: (category: WishlistCategoryFilter) => void;
  onRemoveVehicle: (vehicleId: string) => void;
  onExploreCars: () => void;
}

export function WishlistScreen({
  savedVehicles,
  selectedCategory,
  onSelectCategory,
  onRemoveVehicle,
  onExploreCars,
}: WishlistScreenProps) {
  const {sections: groupedSections, counts: categoryCounts} = useMemo(
    () => groupWishlistVehicles(savedVehicles),
    [savedVehicles],
  );

  const visibleSections = useMemo(() => {
    if (selectedCategory === 'All') {
      return groupedSections.filter((section) => section.vehicles.length > 0);
    }

    return groupedSections.filter(
      (section) =>
        section.filterKey === selectedCategory && section.vehicles.length > 0,
    );
  }, [groupedSections, selectedCategory]);

  // When the last car in the selected category is removed, fall back to "All"
  // instead of leaving the user on an empty filter.
  const handleRemoveVehicle = (vehicleId: string) => {
    const remainingVehicles = savedVehicles.filter(
      (vehicle) => vehicle.id !== vehicleId,
    );
    onRemoveVehicle(vehicleId);
    onSelectCategory(
      resolveCategoryAfterRemoval(selectedCategory, remainingVehicles),
    );
  };

  if (savedVehicles.length === 0) {
    return (
      <div className="flex h-full flex-col overflow-y-auto overscroll-y-contain bg-white">
        <header className="bg-white px-4 pb-3 pt-[calc(20px+env(safe-area-inset-top,0px))]">
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink-primary">
            Wishlist
          </h1>
          <p className="mt-1 text-[14px] font-normal leading-relaxed text-ink-secondary">
            Your favourite cars, all in one place.
          </p>
        </header>

        <main
          aria-label="Wishlist"
          className="flex flex-1 flex-col items-center justify-center bg-white px-6 pb-8 pt-6 text-center"
        >
          <div
            aria-hidden="true"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-pill text-ink-primary"
          >
            <Heart className="h-6 w-6" strokeWidth={1.75} />
          </div>

          <h2 className="mt-4 text-[18px] font-semibold leading-snug tracking-[-0.015em] text-ink-primary">
            Your Wishlist is empty
          </h2>

          <p className="mt-1.5 max-w-[270px] text-[14px] font-normal leading-relaxed text-ink-secondary">
            Save the cars you love and find them here whenever you need them.
          </p>

          <button
            type="button"
            onClick={onExploreCars}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-[14px] font-semibold text-brand transition-all duration-150 hover:bg-brand/5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35"
          >
            Explore Cars
          </button>
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto overscroll-y-contain bg-white">
      <header className="bg-white px-4 pb-3 pt-[calc(20px+env(safe-area-inset-top,0px))]">
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink-primary">
          Wishlist
        </h1>
        <p className="mt-1 text-[14px] font-normal leading-relaxed text-ink-secondary">
          Your favourite cars, all in one place.
        </p>

        <div className="mt-3.5">
          <WishlistCategoryFilterPills
            selected={selectedCategory}
            counts={categoryCounts}
            onSelect={onSelectCategory}
          />
        </div>
      </header>

      <main
        aria-label="Wishlist"
        className="flex-1 bg-white px-4 pb-8 pt-3"
      >
        {visibleSections.length > 0 ? (
          <div className="flex flex-col gap-7">
            {visibleSections.map(({key, heading, vehicles}) => (
              <section key={key} aria-label={heading} className="w-full">
                <h2 className="mb-3 text-[18px] font-semibold leading-snug tracking-[-0.015em] text-ink-primary">
                  {heading}
                </h2>

                <div className="grid grid-cols-2 gap-3.5">
                  {vehicles.map((vehicle) => (
                    <WishlistVehicleCard
                      key={vehicle.id}
                      vehicle={vehicle}
                      onRemove={handleRemoveVehicle}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <p className="text-[15px] font-semibold text-ink-primary">
              {selectedCategory === 'All'
                ? 'Your Wishlist is empty.'
                : getCategoryEmptyHeading(selectedCategory)}
            </p>
            <p className="mt-1 text-[13.5px] text-ink-secondary">
              View all saved vehicles or save more from Explore.
            </p>
            <button
              type="button"
              onClick={() => onSelectCategory('All')}
              className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-[14px] font-semibold text-ink-primary transition-colors duration-150 hover:bg-surface-pill active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
            >
              Show all saved cars
            </button>
          </div>
        )}

        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={onExploreCars}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-[14px] font-semibold text-brand transition-all duration-150 hover:bg-brand/5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35"
          >
            Explore Cars
          </button>
        </div>
      </main>
    </div>
  );
}
