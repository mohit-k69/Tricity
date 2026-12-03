/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useRef, useState} from 'react';
import {BookTestDriveSheet} from './components/BookTestDriveSheet';
import {BottomNav} from './components/BottomNav';
import {ExploreScreen, type ExploreDetail} from './components/ExploreScreen';
import {MobileContainer} from './components/MobileContainer';
import {ProfileSheet} from './components/ProfileSheet';
import {RizzAiScreen} from './components/RizzAiScreen';
import {SlideStack} from './components/SlideStack';
import {Toast, useToast} from './components/Toast';
import {RizzGuide} from './components/RizzGuide';
import {useAuth} from './context/AuthContext';
import {useRizzChat} from './hooks/useRizzChat';
import type {Car, CarSortOption} from './types/car';
import {BOTTOM_NAV_TABS, type BottomNavTab, type LocationFilter} from './types/explore';
import type {TestDriveNotification} from './types/notification';
import {initialsFor} from './utils/authValidation';
import {isFirstVisit, markGuideSeen} from './utils/firstVisitGuide';

/** Test-drive updates will come from the bookings backend; empty until then. */
const NO_NOTIFICATIONS: readonly TestDriveNotification[] = [];

/**
 * Pause between the login sheet closing and the booking sheet opening, so the
 * first sheet has slid away and dropped its history entry.
 */
const SHEET_HANDOFF_MS = 320;

/** Delay before the first-visit guide appears, so the app is seen first. */
const GUIDE_DELAY_MS = 1500;

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Marks the history entry we push when a screen opens inside Explore. */
const EXPLORE_DETAIL_HISTORY_KEY = 'tricityExploreDetail';

export default function App() {
  const [activeTab, setActiveTab] = useState<BottomNavTab>('explore');
  const [selectedLocation, setSelectedLocation] = useState<LocationFilter>('All');
  // Remembered across cities for the session: a buyer sorting by price usually wants it everywhere.
  const [listSort, setListSort] = useState<CarSortOption>('latest');

  // Screen pushed on top of Explore (a city's full list, or notifications).
  // `exploreDetail` is kept after closing so it stays drawn while sliding away.
  const [exploreDetail, setExploreDetail] = useState<ExploreDetail | null>(null);
  const [isExploreDetailOpen, setIsExploreDetailOpen] = useState(false);

  const exploreHomeScrollRef = useRef<HTMLDivElement>(null);
  const rizzChat = useRizzChat();
  const {toast, showToast} = useToast();
  const auth = useAuth();

  // Test-drive booking. `bookingCar` is kept after closing so the sheet slides away with its content.
  const [bookingCar, setBookingCar] = useState<Car | null>(null);
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [bookingFormKey, setBookingFormKey] = useState(0);
  // A car chosen while signed out: booked as soon as they finish signing in.
  const [carAwaitingSignIn, setCarAwaitingSignIn] = useState<Car | null>(null);

  const openBooking = useCallback((car: Car) => {
    setBookingCar(car);
    setBookingFormKey((key) => key + 1);
    setIsBookingOpen(true);
  }, []);

  const handleBookTestDrive = (car: Car) => {
    if (car.stock_status !== 'available') return;
    if (!auth.requireAuth()) {
      setCarAwaitingSignIn(car);
      return;
    }
    openBooking(car);
  };

  useEffect(() => {
    if (!carAwaitingSignIn || auth.isLoginOpen) return;
    if (!auth.user) {
      // Closed the login sheet without signing in.
      setCarAwaitingSignIn(null);
      return;
    }
    const car = carAwaitingSignIn;
    const timeout = window.setTimeout(() => {
      setCarAwaitingSignIn(null);
      openBooking(car);
    }, SHEET_HANDOFF_MS);
    return () => window.clearTimeout(timeout);
  }, [carAwaitingSignIn, auth.isLoginOpen, auth.user, openBooking]);

  // Signing out (or deleting the account) closes any open booking form.
  useEffect(() => {
    if (!auth.user) setIsBookingOpen(false);
  }, [auth.user]);

  // One-time guide pointing first-time visitors to Rizz AI (the RAG demo).
  const [isGuideEligible, setIsGuideEligible] = useState(() =>
    isFirstVisit(browserStorage()),
  );
  const [isGuideVisible, setIsGuideVisible] = useState(false);

  const finishGuide = useCallback(() => {
    markGuideSeen(browserStorage());
    setIsGuideEligible(false);
    setIsGuideVisible(false);
  }, []);

  // Show it only on the Explore home with nothing else open, after a pause.
  // Signing in or opening Rizz AI first means it's no longer needed.
  const isCalmExploreHome =
    activeTab === 'explore' && !isExploreDetailOpen && !auth.isLoginOpen;
  useEffect(() => {
    if (!isGuideEligible) return;
    if (auth.user || activeTab === 'rizz-ai') {
      finishGuide();
      return;
    }
    if (!isCalmExploreHome || isGuideVisible) return;
    const timeout = window.setTimeout(() => {
      setIsGuideVisible(true);
      // Remember straight away: it is shown once, even if they reload or leave.
      markGuideSeen(browserStorage());
    }, GUIDE_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [isGuideEligible, isGuideVisible, isCalmExploreHome, activeTab, auth.user, finishGuide]);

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
              detail={exploreDetail}
              isDetailOpen={isExploreDetailOpen}
              onOpenDetail={openExploreDetail}
              onCloseDetail={closeExploreDetail}
              notifications={NO_NOTIFICATIONS}
              onProfilePress={auth.openLogin}
              profileInitials={
                auth.user ? initialsFor(auth.user.name, auth.user.email) || '?' : null
              }
              listSort={listSort}
              onListSortChange={setListSort}
              onBookTestDrive={handleBookTestDrive}
            />,
            <RizzAiScreen
              key="rizz-ai"
              messages={rizzChat.messages}
              isReplying={rizzChat.isReplying}
              onSendMessage={rizzChat.sendMessage}
              onRetry={rizzChat.retry}
              onBookTestDrive={handleBookTestDrive}
              onShowMessage={showToast}
            />,
          ]}
        />
        <Toast toast={toast} raised={activeTab === 'rizz-ai'} />
      </div>

      <BottomNav activeTab={activeTab} onTabPress={handleTabPress} />

      {isGuideVisible ? (
        <RizzGuide
          onTryRizzAi={() => {
            finishGuide();
            setActiveTab('rizz-ai');
          }}
          onDismiss={finishGuide}
        />
      ) : null}

      <BookTestDriveSheet
        key={bookingFormKey}
        car={bookingCar}
        isOpen={isBookingOpen}
        onClose={() => setIsBookingOpen(false)}
        onShowMessage={showToast}
      />

      <ProfileSheet
        isOpen={auth.isLoginOpen}
        onClose={auth.closeLogin}
        auth={auth}
        onShowMessage={showToast}
      />
    </MobileContainer>
  );
}
