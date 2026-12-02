import {Heart} from 'lucide-react';
import {useMemo, useState} from 'react';
import type {VehicleCategory, VehicleListing} from '../types/vehicle';
import {
  WishlistCategoryFilterPills,
  type WishlistCategoryFilter,
} from './WishlistCategoryFilterPills';
import {WishlistVehicleCard} from './WishlistVehicleCard';

interface WishlistScreenProps {
  savedVehicles: readonly VehicleListing[];
  onRemoveVehicle: (vehicleId: string) => void;
  onExploreCars: () => void;
}

interface WishlistSection {
  key: string;
  heading: string;
  filterKey: VehicleCategory | 'Other';
  vehicles: VehicleListing[];
}

const CATEGORY_SECTIONS: readonly {
  category: VehicleCategory;
  heading: string;
}[] = [
  {category: 'SUV', heading: 'SUVs'},
  {category: 'Sedan', heading: 'Sedans'},
  {category: 'City', heading: 'City Cars'},
] as const;

export function WishlistScreen({
  savedVehicles,
  onRemoveVehicle,
  onExploreCars,
}: WishlistScreenProps) {
  const [selectedCategory, setSelectedCategory] =
    useState<WishlistCategoryFilter>('All');

  const groupedSections = useMemo<WishlistSection[]>(() => {
    const sections: WishlistSection[] = CATEGORY_SECTIONS.map(
      ({category, heading}) => ({
        key: category,
        heading,
        filterKey: category,
        vehicles: savedVehicles.filter((vehicle) => vehicle.category === category),
      }),
    );

    const uncategorized = savedVehicles.filter(
      (vehicle) =>
        vehicle.category !== 'SUV' &&
        vehicle.category !== 'Sedan' &&
        vehicle.category !== 'City',
    );

    if (uncategorized.length > 0) {
      sections.push({
        key: 'Other',
        heading: 'Other Cars',
        filterKey: 'Other',
        vehicles: uncategorized,
      });
    }

    return sections;
  }, [savedVehicles]);

  const categoryCounts = useMemo<Record<WishlistCategoryFilter, number>>(() => {
    const countByCategory = (category: VehicleCategory): number =>
      groupedSections.find((section) => section.filterKey === category)?.vehicles
        .length ?? 0;

    return {
      All: savedVehicles.length,
      SUV: countByCategory('SUV'),
      Sedan: countByCategory('Sedan'),
      City: countByCategory('City'),
    };
  }, [groupedSections, savedVehicles.length]);

  const visibleSections = useMemo(() => {
    if (selectedCategory === 'All') {
      return groupedSections.filter((section) => section.vehicles.length > 0);
    }

    return groupedSections.filter(
      (section) =>
        section.filterKey === selectedCategory && section.vehicles.length > 0,
    );
  }, [groupedSections, selectedCategory]);

  if (savedVehicles.length === 0) {
    return (
      <>
        <header className="bg-white px-4 pb-3 pt-[calc(20px+env(safe-area-inset-top,0px))]">
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-[#222222]">
            Wishlist
          </h1>
          <p className="mt-1 text-[14px] font-normal leading-relaxed text-[#717171]">
            Your favourite cars, all in one place.
          </p>
        </header>

        <main
          aria-label="Wishlist"
          className="flex flex-1 flex-col items-center justify-center bg-white px-6 pb-[calc(88px+env(safe-area-inset-bottom,0px))] pt-6 text-center"
        >
          <div
            aria-hidden="true"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-[#f2f2f2] text-[#222222]"
          >
            <Heart className="h-6 w-6" strokeWidth={1.75} />
          </div>

          <h2 className="mt-4 text-[18px] font-semibold leading-snug tracking-[-0.015em] text-[#222222]">
            Your Wishlist is empty
          </h2>

          <p className="mt-1.5 max-w-[270px] text-[14px] font-normal leading-relaxed text-[#717171]">
            Save the cars you love and find them here whenever you need them.
          </p>

          <button
            type="button"
            onClick={onExploreCars}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-[14px] font-semibold text-[#ff385c] transition-all duration-150 hover:bg-[#ff385c]/5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff385c]/35"
          >
            Explore Cars
          </button>
        </main>
      </>
    );
  }

  return (
    <>
      <header className="bg-white px-4 pb-3 pt-[calc(20px+env(safe-area-inset-top,0px))]">
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-[#222222]">
          Wishlist
        </h1>
        <p className="mt-1 text-[14px] font-normal leading-relaxed text-[#717171]">
          Your favourite cars, all in one place.
        </p>

        <div className="mt-3.5">
          <WishlistCategoryFilterPills
            selected={selectedCategory}
            counts={categoryCounts}
            onSelect={setSelectedCategory}
          />
        </div>
      </header>

      <main
        aria-label="Wishlist"
        className="flex-1 bg-white px-4 pb-[calc(88px+env(safe-area-inset-bottom,0px))] pt-3"
      >
        {visibleSections.length > 0 ? (
          <div className="flex flex-col gap-7">
            {visibleSections.map(({key, heading, vehicles}) => (
              <section key={key} aria-label={heading} className="w-full">
                <h2 className="mb-3 text-[18px] font-semibold leading-snug tracking-[-0.015em] text-[#222222]">
                  {heading}
                </h2>

                <div className="grid grid-cols-2 gap-3.5">
                  {vehicles.map((vehicle) => (
                    <WishlistVehicleCard
                      key={vehicle.id}
                      vehicle={vehicle}
                      onRemove={onRemoveVehicle}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <p className="text-[15px] font-semibold text-[#222222]">
              No saved {selectedCategory === 'City' ? 'City Cars' : `${selectedCategory}s`} yet
            </p>
            <p className="mt-1 text-[13.5px] text-[#717171]">
              View all saved vehicles or save more from Explore.
            </p>
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-[14px] font-semibold text-[#222222] transition-colors duration-150 hover:bg-[#f2f2f2] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222222]/25"
            >
              Show all saved cars
            </button>
          </div>
        )}

        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={onExploreCars}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-[14px] font-semibold text-[#ff385c] transition-all duration-150 hover:bg-[#ff385c]/5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff385c]/35"
          >
            Explore Cars
          </button>
        </div>
      </main>
    </>
  );
}
