import type {VehicleListing} from '../types/vehicle';
import {priceInLakh} from './vehicleFormat.ts';

export type VehicleSortOption =
  | 'recommended'
  | 'price-asc'
  | 'price-desc'
  | 'km-asc'
  | 'year-desc';

export const VEHICLE_SORT_OPTIONS: readonly {
  value: VehicleSortOption;
  label: string;
  /** Shorter label for the sort button. */
  shortLabel: string;
}[] = [
  {value: 'recommended', label: 'Recommended', shortLabel: 'Recommended'},
  {value: 'price-asc', label: 'Price: Low to High', shortLabel: 'Price: Low to High'},
  {value: 'price-desc', label: 'Price: High to Low', shortLabel: 'Price: High to Low'},
  {value: 'km-asc', label: 'Kilometres: Lowest first', shortLabel: 'Lowest km'},
  {value: 'year-desc', label: 'Year: Newest first', shortLabel: 'Newest first'},
] as const;

/** Most booked, then most searched, then the rest. */
function demandRank(vehicle: VehicleListing): number {
  switch (vehicle.demandTag) {
    case 'Most booked':
      return 0;
    case 'Most searched':
      return 1;
    default:
      return 2;
  }
}

/** Ascending compare where unknown values always sort last, whatever the direction. */
function compareKnownFirst(
  a: number | null | undefined,
  b: number | null | undefined,
  direction: 1 | -1,
): number {
  const aKnown = a !== null && a !== undefined;
  const bKnown = b !== null && b !== undefined;
  if (!aKnown || !bKnown) {
    return aKnown === bKnown ? 0 : aKnown ? -1 : 1;
  }
  return (a - b) * direction;
}

/**
 * Returns a new sorted array (input untouched). Ties fall back to the
 * original inventory order so the list never shuffles between renders.
 */
export function sortVehicles(
  vehicles: readonly VehicleListing[],
  option: VehicleSortOption,
): VehicleListing[] {
  const indexed = vehicles.map((vehicle, index) => ({vehicle, index}));

  const compare = (a: VehicleListing, b: VehicleListing): number => {
    switch (option) {
      case 'price-asc':
        return compareKnownFirst(priceInLakh(a), priceInLakh(b), 1);
      case 'price-desc':
        return compareKnownFirst(priceInLakh(a), priceInLakh(b), -1);
      case 'km-asc':
        return compareKnownFirst(a.kmDriven, b.kmDriven, 1);
      case 'year-desc':
        return (
          compareKnownFirst(a.year, b.year, -1) ||
          compareKnownFirst(a.kmDriven, b.kmDriven, 1)
        );
      case 'recommended':
      default:
        return demandRank(a) - demandRank(b);
    }
  };

  return indexed
    .sort((a, b) => compare(a.vehicle, b.vehicle) || a.index - b.index)
    .map(({vehicle}) => vehicle);
}
