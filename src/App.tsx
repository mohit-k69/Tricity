/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useEffect, useRef, useState} from 'react';
import {BottomNav} from './components/BottomNav';
import {LocationCarSection} from './components/LocationCarSection';
import {LocationFilterPills} from './components/LocationFilterPills';
import {MobileContainer} from './components/MobileContainer';
import {SearchBar} from './components/SearchBar';
import {WishlistScreen} from './components/WishlistScreen';
import {SAMPLE_VEHICLES_BY_CITY} from './data/sampleVehicles';
import {useWishlist} from './hooks/useWishlist';
import type {BottomNavTab, LocationFilter} from './types/explore';
import type {VehicleCity} from './types/vehicle';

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

    if (tab === 'wishlist') {
      setActiveTab('wishlist');
      setIsHeaderScrolled(false);
      window.scrollTo({top: 0});
    }
  };

  const visibleSections =
    selectedLocation === 'All'
      ? LOCATION_SECTIONS
      : LOCATION_SECTIONS.filter((section) => section.city === selectedLocation);

  return (
    <MobileContainer>
      {activeTab === 'wishlist' ? (
        <WishlistScreen
          savedVehicles={savedVehicles}
          onRemoveVehicle={removeFromWishlist}
          onExploreCars={handleNavigateToExplore}
        />
      ) : (
        <>
          <header
            className={`sticky top-0 z-30 border-b bg-white px-4 pb-3 pt-[calc(14px+env(safe-area-inset-top,0px))] transition-colors duration-150 ${
              isHeaderScrolled ? 'border-[#ebebeb]' : 'border-transparent'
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
            <div className="flex flex-col gap-6">
              {visibleSections.map(({city, title}) => (
                <LocationCarSection
                  key={city}
                  title={title}
                  vehicles={SAMPLE_VEHICLES_BY_CITY[city]}
                  savedWishlistIds={savedIdSet}
                  onToggleWishlist={toggleWishlist}
                  savedScrollLeft={carouselScrollPositionsRef.current[city]}
                  onScrollPositionChange={(scrollLeft) => {
                    carouselScrollPositionsRef.current[city] = scrollLeft;
                  }}
                />
              ))}
            </div>
          </main>
        </>
      )}

      <BottomNav activeTab={activeTab} onTabPress={handleTabPress} />
    </MobileContainer>
  );
}
