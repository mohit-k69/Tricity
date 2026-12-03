import {forwardRef} from 'react';
import {useScrolled} from '../hooks/useScrolled';
import type {Car, CarCity, CarSortOption} from '../types/car';
import {BackHeader} from './BackHeader';
import {VehicleList} from './VehicleList';

interface CityListingsScreenProps {
  title: string;
  city: CarCity;
  sort: CarSortOption;
  onSortChange: (sort: CarSortOption) => void;
  onBookTestDrive: (car: Car) => void;
  onBack: () => void;
}

/** Every listing for one city, as a single sortable vertical list. */
export const CityListingsScreen = forwardRef<HTMLDivElement, CityListingsScreenProps>(
  function CityListingsScreen(
    {title, city, sort, onSortChange, onBookTestDrive, onBack},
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
            key={city}
            city={city}
            placeName={city}
            sort={sort}
            onSortChange={onSortChange}
            onBookTestDrive={onBookTestDrive}
          />
        </main>
      </div>
    );
  },
);
