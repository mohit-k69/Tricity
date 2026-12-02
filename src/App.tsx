/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useEffect, useRef, useState} from 'react';
import {BottomNav} from './components/BottomNav';
import {ExploreTopBar} from './components/ExploreTopBar';
import {LocationCarSection} from './components/LocationCarSection';
import {LocationFilterPills} from './components/LocationFilterPills';
import {MobileContainer} from './components/MobileContainer';
import {RizzAiScreen} from './components/RizzAiScreen';
import {Toast, useToast} from './components/Toast';
import {WishlistScreen} from './components/WishlistScreen';
import {SAMPLE_VEHICLES_BY_CITY} from './data/sampleVehicles';
import {useRizzChat} from './hooks/useRizzChat';
import {useWishlist} from './hooks/useWishlist';
import {
  BOTTOM_NAV_TABS,
  type BottomNavTab,
  type LocationFilter,
  type WishlistCategoryFilter,
} from './types/explore';
import type {VehicleCity} from './types/vehicle';

const LOCATION_SECTIONS: readonly {city: VehicleCity; title: string}[] = [
  {city: 'Chandigarh', title: 'Cars in Chandigarh'},
  {city: 'Panchkula', title: 'Cars in Panchkula'},
  {city: 'Mohali', title: 'Cars in Mohali'},
] as const;

type TransitionDirection = 'forward' | 'backward' | 'none';

export default function App() {
  const [activeTab, setActiveTab] = useState<BottomNavTab>('explore');
  // Which way the incoming screen slides: decided by tab order in the bottom nav.
  const [transitionDirection, setTransitionDirection] =
    useState<TransitionDirection>('none');
  const [selectedLocation, setSelectedLocation] = useState<LocationFilter>('All');
  const [expandedCities, setExpandedCities] = useState<ReadonlySet<VehicleCity>>(
    () => new Set(),
  );
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  // Lives here (not in WishlistScreen) so the chosen category survives tab switches.
  const [wishlistCategory, setWishlistCategory] =
    useState<WishlistCategoryFilter>('All');

  const {savedIdSet, savedVehicles, toggleWishlist, removeFromWishlist} =
    useWishlist();
  const rizzChat = useRizzChat();
  const {toast, showToast} = useToast();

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

  const navigateToTab = (tab: BottomNavTab) => {
    if (tab === activeTab) {
      if (tab === 'explore') {
        window.scrollTo({top: 0, behavior: 'smooth'});
      }
      return;
    }

    const fromIndex = BOTTOM_NAV_TABS.indexOf(activeTab);
    const toIndex = BOTTOM_NAV_TABS.indexOf(tab);
    setTransitionDirection(toIndex > fromIndex ? 'forward' : 'backward');
    setActiveTab(tab);
    setIsHeaderScrolled(false);
    window.scrollTo({top: 0});
  };

  const toggleCityExpanded = (city: VehicleCity) => {
    setExpandedCities((current) => {
      const next = new Set(current);
      if (next.has(city)) {
        next.delete(city);
      } else {
        next.add(city);
      }
      return next;
    });
  };

  const visibleSections =
    selectedLocation === 'All'
      ? LOCATION_SECTIONS
      : LOCATION_SECTIONS.filter((section) => section.city === selectedLocation);

  const screenAnimationClass =
    transitionDirection === 'forward'
      ? 'animate-screen-forward'
      : transitionDirection === 'backward'
        ? 'animate-screen-backward'
        : '';

  return (
    <MobileContainer>
      {/* Keyed by tab so the slide animation replays on every switch. */}
      <div key={activeTab} className={`flex flex-1 flex-col ${screenAnimationClass}`}>
        {activeTab === 'wishlist' ? (
          <WishlistScreen
            savedVehicles={savedVehicles}
            selectedCategory={wishlistCategory}
            onSelectCategory={setWishlistCategory}
            onRemoveVehicle={removeFromWishlist}
            onExploreCars={() => navigateToTab('explore')}
          />
        ) : activeTab === 'rizz-ai' ? (
          <RizzAiScreen
            messages={rizzChat.messages}
            isReplying={rizzChat.isReplying}
            onSendMessage={rizzChat.sendMessage}
            savedWishlistIds={savedIdSet}
            onToggleWishlist={toggleWishlist}
            onShowMessage={showToast}
          />
        ) : (
          <>
            <header
              className={`sticky top-0 z-30 border-b bg-white px-4 pb-3 pt-[calc(14px+env(safe-area-inset-top,0px))] transition-colors duration-150 ${
                isHeaderScrolled ? 'border-border-hairline' : 'border-transparent'
              }`}
            >
              <ExploreTopBar
                onNotificationsPress={() => showToast('No new notifications')}
                onProfilePress={() => showToast('Profile is coming soon')}
              />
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
                    isExpanded={expandedCities.has(city)}
                    onToggleExpanded={() => toggleCityExpanded(city)}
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
      </div>

      <Toast toast={toast} raised={activeTab === 'rizz-ai'} />
      <BottomNav activeTab={activeTab} onTabPress={navigateToTab} />
    </MobileContainer>
  );
}
