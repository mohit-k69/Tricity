export type LocationFilter = 'All' | 'Chandigarh' | 'Panchkula' | 'Mohali';

export const LOCATION_FILTERS: readonly LocationFilter[] = [
  'All',
  'Chandigarh',
  'Panchkula',
  'Mohali',
] as const;

export type BottomNavTab = 'explore' | 'wishlist' | 'rizz-ai';
