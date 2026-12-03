import type {CarCity, CarCityFilter} from './car.ts';

/** The city pills on Explore, left to right. */
export const LOCATION_FILTERS: readonly CarCityFilter[] = [
  'All',
  'Chandigarh',
  'Panchkula',
  'Mohali',
] as const;

/** A screen pushed on top of Explore: a city's full list, or notifications. */
export type ExploreDetail = {kind: 'city'; city: CarCity} | {kind: 'notifications'};

export type BottomNavTab = 'explore' | 'rizz-ai';

/** Left-to-right order of the bottom navigation; also decides tab slide direction. */
export const BOTTOM_NAV_TABS: readonly BottomNavTab[] = ['explore', 'rizz-ai'] as const;
