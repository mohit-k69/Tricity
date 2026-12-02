/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {SearchX} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {BottomNav} from './components/BottomNav';
import {LocationCarSection} from './components/LocationCarSection';
import {LocationFilterPills} from './components/LocationFilterPills';
import {MobileContainer} from './components/MobileContainer';
import {RizzAiScreen} from './components/RizzAiScreen';
import {SearchBar} from './components/SearchBar';
import {WishlistScreen} from './components/WishlistScreen';
import {SAMPLE_VEHICLES_BY_CITY} from './data/sampleVehicles';
import {useWishlist} from './hooks/useWishlist';
import type {
  BottomNavTab,
  LocationFilter,
  WishlistCategoryFilter,
} from './types/explore';
import type {VehicleCity} from './types/vehicle';
import {filterVehiclesByQuery} from './utils/vehicleSearch';

const LOCATION_SECTIONS: readonly {city: VehicleCity; title: string}[] = [
  {city: 'Chandigarh', title: 'Cars in Chandigarh'},
  {city: 'Panchkula', title: 'Cars in Panchkula'},
  {city: 'Mohali', title: 'Cars in Mohali'},
] as const;

export default function App() {
  const [activeTab, setActiveTab] = useState<BottomNavTab>('explore');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocation, setSelectedLocation] = useState<LocationFilter>('All');
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  // Lives here (not in WishlistScreen) so the chosen category survives tab switches.
  const [wishlistCategory, setWishlistCategory] =
    useState<WishlistCategoryFilter>('All');

  const {savedIdSet, savedVehicles, toggleWishlist, removeFromWishlist} =
    useWishlist();

  // Preserve each city carousel's horizontal scroll offset when switching location filters or tabs.
  const carouselScrollPositionsRef = useRef<Record<VehicleCity, number>>({
    Chandigarh: 0,
    Panchkula: 0,
    Mohali: 0,
  });

  useEffect(() => {
    const handleScroll = () => {
      setIsHeaderScrolled(window.scrollY > 4);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, {passive: true});
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleNavigateToExplore = () => {
    setActiveTab('explore');
    setIsHeaderScrolled(false);
    window.scrollTo({top: 0});
  };

  const handleTabPress = (tab: BottomNavTab) => {
    if (tab === 'explore') {
      if (activeTab === 'explore') {
        window.scrollTo({top: 0, behavior: 'smooth'});
      } else {
        handleNavigateToExplore();
      }
      return;
    }

    setActiveTab(tab);
    setIsHeaderScrolled(false);
    window.scrollTo({top: 0});
  };

  const visibleSections = useMemo(() => {
    const sectionsForLocation =
      selectedLocation === 'All'
        ? LOCATION_SECTIONS
        : LOCATION_SECTIONS.filter((section) => section.city === selectedLocation);

    return sectionsForLocation
      .map((section) => ({
        ...section,
        vehicles: filterVehiclesByQuery(
          SAMPLE_VEHICLES_BY_CITY[section.city],
          searchQuery,
        ),
      }))
      .filter((section) => section.vehicles.length > 0);
  }, [selectedLocation, searchQuery]);

  const isSearching = searchQuery.trim().length > 0;

  return (
    <MobileContainer>
      {activeTab === 'wishlist' ? (
        <WishlistScreen
          savedVehicles={savedVehicles}
          selectedCategory={wishlistCategory}
          onSelectCategory={setWishlistCategory}
          onRemoveVehicle={removeFromWishlist}
          onExploreCars={handleNavigateToExplore}
        />
      ) : activeTab === 'rizz-ai' ? (
        <RizzAiScreen onExploreCars={handleNavigateToExplore} />
      ) : (
        <>
          <header
            className={`sticky top-0 z-30 border-b bg-white px-4 pb-3 pt-[calc(14px+env(safe-area-inset-top,0px))] transition-colors duration-150 ${
              isHeaderScrolled ? 'border-border-hairline' : 'border-transparent'
            }`}
          >
            <SearchBar value={searchQuery} onChange={setSearchQuery} />
            <div className="mt-3.5">
              <LocationFilterPills
                selected={selectedLocation}
                onSelect={setSelectedLocation}
              />
            </div>
          </header>

          <main
            aria-label="Explore"
            className="flex-1 bg-white pt-2 pb-[calc(88px+env(safe-area-inset-bottom,0px))]"
          >
            {visibleSections.length > 0 ? (
              <div className="flex flex-col gap-6">
                {visibleSections.map(({city, title, vehicles}) => (
                  <LocationCarSection
                    // Remount when the result set changes so the carousel starts at the first match.
                    key={isSearching ? `${city}:${searchQuery}` : city}
                    title={title}
                    vehicles={vehicles}
                    savedWishlistIds={savedIdSet}
                    onToggleWishlist={toggleWishlist}
                    savedScrollLeft={
                      isSearching ? 0 : carouselScrollPositionsRef.current[city]
                    }
                    onScrollPositionChange={(scrollLeft) => {
                      if (!isSearching) {
                        carouselScrollPositionsRef.current[city] = scrollLeft;
                      }
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <div
                  aria-hidden="true"
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-pill text-ink-primary"
                >
                  <SearchX className="h-6 w-6" strokeWidth={1.75} />
                </div>
                <h2 className="mt-4 text-[18px] font-semibold leading-snug tracking-[-0.015em] text-ink-primary">
                  No cars found
                </h2>
                <p className="mt-1.5 max-w-[270px] text-[14px] font-normal leading-relaxed text-ink-secondary">
                  {selectedLocation === 'All'
                    ? `Nothing matches "${searchQuery.trim()}". Try a car name, sector or fuel type.`
                    : `Nothing in ${selectedLocation} matches "${searchQuery.trim()}". Try another location or search.`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedLocation('All');
                  }}
                  className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-[14px] font-semibold text-brand-coral transition-all duration-150 hover:bg-brand-coral/5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-coral/35"
                >
                  {selectedLocation === 'All' ? 'Clear search' : 'Clear search & filters'}
                </button>
              </div>
            )}
          </main>
        </>
      )}

      <BottomNav activeTab={activeTab} onTabPress={handleTabPress} />
    </MobileContainer>
  );
}
