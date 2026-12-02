export type LocationFilter = 'All' | 'Chandigarh' | 'Panchkula' | 'Mohali';

export const LOCATION_FILTERS: readonly LocationFilter[] = [
  'All',
  'Chandigarh',
  'Panchkula',
  'Mohali',
] as const;

export type BottomNavTab = 'explore' | 'wishlist' | 'rizz-ai';

export type WishlistCategoryFilter = 'All' | 'SUV' | 'Sedan' | 'City';

export const WISHLIST_CATEGORY_FILTERS: readonly WishlistCategoryFilter[] = [
  'All',
  'SUV',
  'Sedan',
  'City',
] as const;
