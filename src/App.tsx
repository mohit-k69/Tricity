/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useRef, useState} from 'react';
import {BookTestDriveSheet} from './components/booking/BookTestDriveSheet';
import {RizzAiScreen} from './components/chat/RizzAiScreen';
import {ExploreScreen} from './components/explore/ExploreScreen';
import {BottomNav} from './components/layout/BottomNav';
import {MobileContainer} from './components/layout/MobileContainer';
import {SlideStack} from './components/layout/SlideStack';
import {Toast, useToast} from './components/layout/Toast';
import {RizzGuide} from './components/onboarding/RizzGuide';
import {ProfileSheet} from './components/profile/ProfileSheet';
import {useAuth} from './context/AuthContext';
import {useExploreDetail} from './hooks/useExploreDetail';
import {useFirstVisitGuide} from './hooks/useFirstVisitGuide';
import {useRizzChat} from './hooks/useRizzChat';
import {useTestDriveBooking} from './hooks/useTestDriveBooking';
import type {Car, CarCityFilter, CarSortOption} from './types/car';
import {BOTTOM_NAV_TABS, type BottomNavTab} from './types/explore';
import type {TestDriveNotification} from './types/notification';
import {initialsFor} from './utils/authValidation';

/** Test-drive updates will come from the bookings backend; empty until then. */
const NO_NOTIFICATIONS: readonly TestDriveNotification[] = [];

export default function App() {
  const [activeTab, setActiveTab] = useState<BottomNavTab>('explore');
  const [selectedLocation, setSelectedLocation] = useState<CarCityFilter>('All');
  // Remembered across cities for the session: a buyer sorting by price usually wants it everywhere.
  const [listSort, setListSort] = useState<CarSortOption>('latest');

  const exploreHomeScrollRef = useRef<HTMLDivElement>(null);
  const exploreDetail = useExploreDetail();
  const rizzChat = useRizzChat();
  const {toast, showToast} = useToast();
  const auth = useAuth();
  const booking = useTestDriveBooking(auth);
  const guide = useFirstVisitGuide({
    isOnRizzAi: activeTab === 'rizz-ai',
    isExploreHomeCalm: activeTab === 'explore' && !exploreDetail.isOpen && !auth.isLoginOpen,
    isSignedIn: auth.user !== null,
  });

  // In the chat, guests sign in inside the conversation, then the booking sheet opens.
  const bookFromChat = (car: Car) => {
    if (car.stock_status !== 'available') return;
    if (auth.user) booking.bookTestDrive(car);
    else rizzChat.startBookingFlow({type: 'book', carId: car.id}, car);
  };

  const handleTabPress = (tab: BottomNavTab) => {
    if (tab === activeTab) {
      // Re-tapping Explore steps back out of a pushed screen, then scrolls to top.
      if (tab === 'explore') {
        if (exploreDetail.isOpen) {
          exploreDetail.close();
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
              detail={exploreDetail.detail}
              isDetailOpen={exploreDetail.isOpen}
              onOpenDetail={exploreDetail.open}
              onCloseDetail={exploreDetail.close}
              notifications={NO_NOTIFICATIONS}
              onProfilePress={auth.openLogin}
              profileInitials={
                auth.user ? initialsFor(auth.user.name, auth.user.email) || '?' : null
              }
              listSort={listSort}
              onListSortChange={setListSort}
              onBookTestDrive={booking.bookTestDrive}
            />,
            <RizzAiScreen
              key="rizz-ai"
              messages={rizzChat.messages}
              isReplying={rizzChat.isReplying}
              onSendMessage={rizzChat.sendMessage}
              onRetry={rizzChat.retry}
              onBookTestDrive={bookFromChat}
              onOpenBookingSheet={booking.bookTestDrive}
              onSelectBooking={rizzChat.selectBookingInPanel}
              onFinishBookingPanel={rizzChat.finishBookingPanel}
              onShowMessage={showToast}
            />,
          ]}
        />
        <Toast toast={toast} raised={activeTab === 'rizz-ai'} />
      </div>

      <BottomNav activeTab={activeTab} onTabPress={handleTabPress} />

      {guide.isVisible ? (
        <RizzGuide
          onTryRizzAi={() => {
            guide.finish();
            setActiveTab('rizz-ai');
          }}
          onDismiss={guide.finish}
        />
      ) : null}

      <BookTestDriveSheet
        key={booking.formKey}
        car={booking.car}
        isOpen={booking.isOpen}
        onClose={booking.close}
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
