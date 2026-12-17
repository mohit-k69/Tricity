import {useLayoutEffect, useRef, type RefObject} from 'react';
import {useScrolled} from '../../hooks/useScrolled';
import type {Car, CarCity, CarCityFilter, CarSortOption} from '../../types/car';
import type {ExploreDetail} from '../../types/explore';
import type {TestDriveNotification} from '../../types/notification';
import {CarList} from '../cars/CarList';
import {CityCarSection} from '../cars/CityCarSection';
import {SlideStack} from '../layout/SlideStack';
import {CityListingsScreen} from './CityListingsScreen';
import {ExploreTopBar} from './ExploreTopBar';
import {LocationFilterPills} from './LocationFilterPills';
import {NotificationsScreen} from './NotificationsScreen';

const LOCATION_SECTIONS: readonly {city: CarCity; title: string}[] = [
  {city: 'Chandigarh', title: 'Cars in Chandigarh'},
  {city: 'Panchkula', title: 'Cars in Panchkula'},
  {city: 'Mohali', title: 'Cars in Mohali'},
] as const;

const titleForCity = (city: CarCity) =>
  LOCATION_SECTIONS.find((section) => section.city === city)?.title ?? `Cars in ${city}`;

interface ExploreScreenProps {
  homeScrollRef: RefObject<HTMLDivElement | null>;
  selectedLocation: CarCityFilter;
  onSelectLocation: (location: CarCityFilter) => void;
  /** The pushed screen. Kept after closing so it stays visible while sliding away. */
  detail: ExploreDetail | null;
  isDetailOpen: boolean;
  onOpenDetail: (detail: ExploreDetail) => void;
  onCloseDetail: () => void;
  notifications: readonly TestDriveNotification[];
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onProfilePress: () => void;
  profileInitials: string | null;
  /** One sort choice shared by every list (city page and single-city Explore). */
  listSort: CarSortOption;
  onListSortChange: (sort: CarSortOption) => void;
  /** Called by every card's "Book Test Drive" button. */
  onBookTestDrive: (car: Car) => void;
}

export function ExploreScreen({
  homeScrollRef,
  selectedLocation,
  onSelectLocation,
  detail,
  isDetailOpen,
  onOpenDetail,
  onCloseDetail,
  notifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onProfilePress,
  profileInitials,
  listSort,
  onListSortChange,
  onBookTestDrive,
}: ExploreScreenProps) {
  const {isScrolled, onScroll} = useScrolled();
  const detailScrollRef = useRef<HTMLDivElement>(null);
  // Preserve each city carousel's sideways offset across location filter changes.
  const carouselScrollPositionsRef = useRef<Record<CarCity, number>>({
    Chandigarh: 0,
    Panchkula: 0,
    Mohali: 0,
  });

  // A newly opened city list / inbox always starts at the top.
  const detailKey = detail
    ? detail.kind === 'city'
      ? `city:${detail.city}`
      : 'notifications'
    : 'none';
  useLayoutEffect(() => {
    if (isDetailOpen) {
      detailScrollRef.current?.scrollTo({top: 0});
    }
  }, [detailKey, isDetailOpen]);

  const handleSelectLocation = (location: CarCityFilter) => {
    if (location === selectedLocation) {
      return;
    }
    onSelectLocation(location);
    // A different city is a new result set: start reading it from the top.
    homeScrollRef.current?.scrollTo({top: 0});
  };

  const home = (
    <div
      ref={homeScrollRef}
      data-scroll-container
      onScroll={onScroll}
      className="h-full overflow-y-auto overscroll-y-contain bg-white"
    >
      <header
        className={`sticky top-0 z-30 border-b bg-white px-4 pb-3 pt-[calc(14px+env(safe-area-inset-top,0px))] transition-colors duration-150 ${
          isScrolled ? 'border-border-hairline' : 'border-transparent'
        }`}
      >
        <ExploreTopBar
          hasUnreadNotifications={notifications.some((n) => !n.isRead)}
          onNotificationsPress={() => onOpenDetail({kind: 'notifications'})}
          onProfilePress={onProfilePress}
          profileInitials={profileInitials}
        />
        <div className="mt-3.5">
          <LocationFilterPills selected={selectedLocation} onSelect={handleSelectLocation} />
        </div>
      </header>

      <main aria-label="Explore" className="bg-white pb-6 pt-1">
        {selectedLocation === 'All' ? (
          // Overview: one sideways row per city to compare cities at a glance.
          <div className="flex flex-col gap-5">
            {LOCATION_SECTIONS.map(({city, title}, rowIndex) => (
              <CityCarSection
                key={city}
                city={city}
                rowIndex={rowIndex}
                title={title}
                onBookTestDrive={onBookTestDrive}
                onSeeAll={() => onOpenDetail({kind: 'city', city})}
                getSavedScrollLeft={() => carouselScrollPositionsRef.current[city]}
                onScrollPositionChange={(scrollLeft) => {
                  carouselScrollPositionsRef.current[city] = scrollLeft;
                }}
              />
            ))}
          </div>
        ) : (
          // One city chosen: show its full inventory as a sortable list.
          <div className="pt-2">
            <CarList
              key={selectedLocation}
              city={selectedLocation}
              placeName={selectedLocation}
              sort={listSort}
              onSortChange={onListSortChange}
              onBookTestDrive={onBookTestDrive}
            />
          </div>
        )}
      </main>
    </div>
  );

  const detailPanel =
    detail?.kind === 'city' ? (
      <CityListingsScreen
        ref={detailScrollRef}
        title={titleForCity(detail.city)}
        city={detail.city}
        sort={listSort}
        onSortChange={onListSortChange}
        onBookTestDrive={onBookTestDrive}
        onBack={onCloseDetail}
      />
    ) : detail?.kind === 'notifications' ? (
      <NotificationsScreen
        ref={detailScrollRef}
        notifications={notifications}
        onMarkRead={onMarkNotificationRead}
        onMarkAllRead={onMarkAllNotificationsRead}
        onBack={onCloseDetail}
      />
    ) : (
      <div className="h-full bg-white" />
    );

  return <SlideStack activeIndex={isDetailOpen ? 1 : 0} panels={[home, detailPanel]} />;
}
