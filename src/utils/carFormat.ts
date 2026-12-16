import type {Car, CarSortOption} from '../types/car.ts';

const INR_GROUPING = new Intl.NumberFormat('en-IN', {maximumFractionDigits: 0});
const DECIMAL = new Intl.NumberFormat('en-IN', {maximumFractionDigits: 1});
const LAKH = 100_000;

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** "₹14.52 Lakh" for 1452000. Empty when the price is missing. */
export function formatPriceLakh(priceInr: number | null | undefined): string {
  if (!isNumber(priceInr) || priceInr < 0) return '';
  return `₹${(priceInr / LAKH).toFixed(2)} Lakh`;
}

/** "₹14,52,000" (Indian digit grouping), for the price's hover title. */
export function formatPriceFull(priceInr: number | null | undefined): string {
  if (!isNumber(priceInr) || priceInr < 0) return '';
  return `₹${INR_GROUPING.format(Math.round(priceInr))}`;
}

/**
 * Range for EVs ("452 km"), km/kg for CNG ("26.5 km/kg"), kmpl for the rest.
 * Null when the needed figure is missing.
 */
export function formatEfficiency(
  car: Pick<Car, 'fuel_type' | 'mileage_kmpl' | 'ev_range_km'>,
): string | null {
  if (car.fuel_type === 'EV') {
    return isNumber(car.ev_range_km) ? `${DECIMAL.format(car.ev_range_km)} km` : null;
  }
  if (!isNumber(car.mileage_kmpl)) return null;
  return car.fuel_type === 'CNG'
    ? `${DECIMAL.format(car.mileage_kmpl)} km/kg`
    : `${DECIMAL.format(car.mileage_kmpl)} kmpl`;
}

/** "Hyundai Creta". */
export function carTitle(car: Pick<Car, 'make' | 'model'>): string {
  return [car.make, car.model].filter(Boolean).join(' ');
}

/** "2023 Hyundai Creta SX(O)" for bookings and accessible labels. */
export function carFullName(car: Pick<Car, 'year' | 'make' | 'model' | 'variant'>): string {
  return [car.year ? String(car.year) : null, car.make, car.model, car.variant]
    .filter(Boolean)
    .join(' ');
}

/** "2025 Hyundai Grand i10 Nios": the year and car, without the variant. */
export function carYearTitle(car: Pick<Car, 'year' | 'make' | 'model'>): string {
  return [car.year ? String(car.year) : null, car.make, car.model].filter(Boolean).join(' ');
}

/** The one metadata line on a card: "2023 · Petrol · Automatic". */
export function carMetaLine(car: Pick<Car, 'year' | 'fuel_type' | 'transmission'>): string {
  return [car.year ? String(car.year) : null, car.fuel_type, car.transmission?.trim() || null]
    .filter(Boolean)
    .join(' · ');
}

/**
 * "Sector 26, Chandigarh", without repeating the city when the sector
 * text already names it ("Sector 26, Chandigarh" + "Chandigarh").
 */
export function carLocation(car: Pick<Car, 'sector_location' | 'city'>): string {
  const sector = car.sector_location?.trim() ?? '';
  const city = car.city?.trim() ?? '';
  if (!sector) return city;
  if (!city || sector.toLowerCase().includes(city.toLowerCase())) return sector;
  return `${sector}, ${city}`;
}

/** Rows for `.range(from, to)` (both inclusive) on a zero-based page. */
export function pageRange(page: number, pageSize: number): {from: number; to: number} {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const safePage = Math.max(0, Math.floor(page));
  const from = safePage * safeSize;
  return {from, to: from + safeSize - 1};
}

/** Number of pages for `total` rows (at least 1, so "Page 1 of 1" when empty). */
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(Math.max(0, total) / Math.max(1, pageSize)));
}

export const CAR_SORT_OPTIONS: readonly {
  value: CarSortOption;
  label: string;
  /** Shorter label for the sort button. */
  shortLabel: string;
}[] = [
  {value: 'latest', label: 'Recently added', shortLabel: 'Recently added'},
  {value: 'price-asc', label: 'Price: Low to High', shortLabel: 'Price: Low to High'},
  {value: 'price-desc', label: 'Price: High to Low', shortLabel: 'Price: High to Low'},
  {value: 'year-desc', label: 'Year: Newest first', shortLabel: 'Newest first'},
] as const;

/**
 * Postgres ordering for a sort choice. Every option ends with
 * created_at desc, then id, so pages never overlap or skip rows.
 */
export function orderingFor(
  sort: CarSortOption = 'latest',
): readonly {column: keyof Car; ascending: boolean}[] {
  const tail = [
    {column: 'created_at', ascending: false},
    {column: 'id', ascending: true},
  ] as const;
  switch (sort) {
    case 'price-asc':
      return [{column: 'price_inr', ascending: true}, ...tail];
    case 'price-desc':
      return [{column: 'price_inr', ascending: false}, ...tail];
    case 'year-desc':
      return [{column: 'year', ascending: false}, ...tail];
    case 'latest':
    default:
      return tail;
  }
}

/** Loose phone check: 10 to 13 digits, optional leading +, spaces or dashes. */
export function isValidPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!/^\+?[\d\s-]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}
