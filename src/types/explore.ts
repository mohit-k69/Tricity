export type LocationFilter = 'All' | 'Chandigarh' | 'Panchkula' | 'Mohali';

export const LOCATION_FILTERS: readonly LocationFilter[] = [
  'All',
  'Chandigarh',
  'Panchkula',
  'Mohali',
] as const;

export type BottomNavTab = 'explore' | 'rizz-ai';

/** Left-to-right order of the bottom navigation; also decides tab slide direction. */
export const BOTTOM_NAV_TABS: readonly BottomNavTab[] = [
  'explore',
  'rizz-ai',
] as const;

