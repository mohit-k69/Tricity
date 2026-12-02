/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useRef, useState} from 'react';
import {BottomNav} from './components/BottomNav';
import {ExploreScreen, type ExploreDetail} from './components/ExploreScreen';
import {MobileContainer} from './components/MobileContainer';
import {ProfileSheet} from './components/ProfileSheet';
import {RizzAiScreen} from './components/RizzAiScreen';
import {SlideStack} from './components/SlideStack';
import {Toast, useToast} from './components/Toast';
import {WishlistScreen} from './components/WishlistScreen';
import {useAuth} from './hooks/useAuth';
import {useRizzChat} from './hooks/useRizzChat';
import {useWishlist} from './hooks/useWishlist';
import {
  BOTTOM_NAV_TABS,
  type BottomNavTab,
  type LocationFilter,
  type WishlistCategoryFilter,
} from './types/explore';
import type {TestDriveNotification} from './types/notification';
import {initialsFor} from './utils/authValidation';
import type {VehicleSortOption} from './utils/sortVehicles';

/** Test-drive updates will come from the bookings backend; empty until then. */
const NO_NOTIFICATIONS: readonly TestDriveNotification[] = [];

/** Marks the history entry we push when a screen opens inside Explore. */
const EXPLORE_DETAIL_HISTORY_KEY = 'tricityExploreDetail';

export default function App() {
  const [activeTab, setActiveTab] = useState<BottomNavTab>('explore');
  const [selectedLocation, setSelectedLocation] = useState<LocationFilter>('All');
  // Remembered across cities for the session: a buyer sorting by price usually wants it everywhere.
  const [listSort, setListSort] = useState<VehicleSortOption>('recommended');
  // Lives here (not in WishlistScreen) so the chosen category survives tab switches.
  const [wishlistCategory, setWishlistCategory] =
    useState<WishlistCategoryFilter>('All');

  // Screen pushed on top of Explore (a city's full list, or notifications).
  // `exploreDetail` is kept after closing so it stays drawn while sliding away.
  const [exploreDetail, setExploreDetail] = useState<ExploreDetail | null>(null);
  const [isExploreDetailOpen, setIsExploreDetailOpen] = useState(false);

  const exploreHomeScrollRef = useRef<HTMLDivElement>(null);
  const {savedIdSet, savedVehicles, toggleWishlist, removeFromWishlist} =
    useWishlist();
  const rizzChat = useRizzChat();
  const {toast, showToast} = useToast();
  const auth = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const openExploreDetail = (detail: ExploreDetail) => {
    setExploreDetail(detail);
    setIsExploreDetailOpen(true);
    // Lets the phone's back gesture / button return to Explore instead of leaving the app.
    window.history.pushState({[EXPLORE_DETAIL_HISTORY_KEY]: true}, '');
  };

  const closeExploreDetail = useCallback(() => {
    if (window.history.state?.[EXPLORE_DETAIL_HISTORY_KEY]) {
      window.history.back(); // popstate below closes the screen
    } else {
      setIsExploreDetailOpen(false);
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      if (!window.history.state?.[EXPLORE_DETAIL_HISTORY_KEY]) {
        setIsExploreDetailOpen(false);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleTabPress = (tab: BottomNavTab) => {
    if (tab === activeTab) {
      // Re-tapping Explore steps back out of a pushed screen, then scrolls to top.
      if (tab === 'explore') {
        if (isExploreDetailOpen) {
          closeExploreDetail();
        } else {
          exploreHomeScrollRef.current?.scrollTo({top: 0, behavior: 'smooth'});
        }
      }
      return;
    }
    setActiveTab(tab);
  };

  const goToExplore = () => setActiveTab('explore');

  return (
    <MobileContainer>
      <div className="relative min-h-0 flex-1">
        <SlideStack
          activeIndex={BOTTOM_NAV_TABS.indexOf(activeTab)}
          panels={[
            <ExploreScreen
              key="explore"
              homeScrollRef={exploreHomeScrollRef}
              selectedLocation={selectedLocation}
              onSelectLocation={setSelectedLocation}
              savedWishlistIds={savedIdSet}
              onToggleWishlist={toggleWishlist}
              detail={exploreDetail}
              isDetailOpen={isExploreDetailOpen}
              onOpenDetail={openExploreDetail}
              onCloseDetail={closeExploreDetail}
              notifications={NO_NOTIFICATIONS}
              onProfilePress={() => setIsProfileOpen(true)}
              profileInitials={
                auth.user ? initialsFor(auth.user.name, auth.user.email) || '?' : null
              }
              listSort={listSort}
              onListSortChange={setListSort}
            />,
            <WishlistScreen
              key="wishlist"
              savedVehicles={savedVehicles}
              selectedCategory={wishlistCategory}
              onSelectCategory={setWishlistCategory}
              onRemoveVehicle={removeFromWishlist}
              onExploreCars={goToExplore}
            />,
            <RizzAiScreen
              key="rizz-ai"
              messages={rizzChat.messages}
              isReplying={rizzChat.isReplying}
              onSendMessage={rizzChat.sendMessage}
              savedWishlistIds={savedIdSet}
              onToggleWishlist={toggleWishlist}
              onShowMessage={showToast}
            />,
          ]}
        />
        <Toast toast={toast} raised={activeTab === 'rizz-ai'} />
      </div>

      <BottomNav activeTab={activeTab} onTabPress={handleTabPress} />

      <ProfileSheet
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        auth={auth}
        onShowMessage={showToast}
      />
    </MobileContainer>
  );
}
