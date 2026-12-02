import type {WishlistCategoryFilter} from '../types/explore';
import type {VehicleCategory, VehicleListing} from '../types/vehicle';
import {formatKmCompact} from './vehicleFormat.ts';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export const WISHLIST_STORAGE_KEY = 'rizz-ai-wishlist-ids-v1';

const CATEGORY_SECTIONS: readonly {
  category: VehicleCategory;
  heading: string;
}[] = [
  {category: 'SUV', heading: 'SUVs'},
  {category: 'Sedan', heading: 'Sedans'},
  {category: 'City', heading: 'City Cars'},
] as const;

export interface WishlistGroupedSection {
  key: string;
  heading: string;
  filterKey: VehicleCategory | 'Other';
  vehicles: VehicleListing[];
}

export interface SafeVehicleDisplay {
  name: string;
  details: string | null;
  priceAmount: string | null;
}

export function sanitizeWishlistIds(
  raw: unknown,
  validVehiclesById: ReadonlyMap<string, VehicleListing>,
): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const uniqueValidIds = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') {
      continue;
    }
    const normalizedId = item.trim();
    if (normalizedId.length > 0 && validVehiclesById.has(normalizedId)) {
      uniqueValidIds.add(normalizedId);
    }
  }

  return Array.from(uniqueValidIds);
}

export function readWishlistIdsFromStorage(
  storage: Pick<Storage, 'getItem'> | null | undefined,
  validVehiclesById: ReadonlyMap<string, VehicleListing>,
): string[] {
  if (!storage) {
    return [];
  }

  try {
    const raw = storage.getItem(WISHLIST_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return sanitizeWishlistIds(parsed, validVehiclesById);
  } catch {
    return [];
  }
}

export function writeWishlistIdsToStorage(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  ids: readonly string[],
): boolean {
  if (!storage) {
    return false;
  }

  try {
    const uniqueIds = Array.from(new Set(ids));
    storage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(uniqueIds));
    return true;
  } catch {
    return false;
  }
}

export function toggleWishlistId(
  currentIds: readonly string[],
  vehicleId: string,
  validVehiclesById: ReadonlyMap<string, VehicleListing>,
): string[] {
  const normalizedId = vehicleId.trim();
  const deduplicated = Array.from(new Set(currentIds));

  if (deduplicated.includes(normalizedId)) {
    return deduplicated.filter((id) => id !== normalizedId);
  }

  if (!validVehiclesById.has(normalizedId)) {
    return deduplicated;
  }

  return [...deduplicated, normalizedId];
}

export function removeWishlistId(
  currentIds: readonly string[],
  vehicleId: string,
): string[] {
  const normalizedId = vehicleId.trim();
  return Array.from(new Set(currentIds)).filter((id) => id !== normalizedId);
}

export function resolveSavedVehicles(
  ids: readonly string[],
  validVehiclesById: ReadonlyMap<string, VehicleListing>,
): VehicleListing[] {
  const seenIds = new Set<string>();
  const resolved: VehicleListing[] = [];

  for (const rawId of ids) {
    const id = rawId.trim();
    if (!id || seenIds.has(id)) {
      continue;
    }
    const vehicle = validVehiclesById.get(id);
    if (vehicle) {
      seenIds.add(id);
      resolved.push(vehicle);
    }
  }

  return resolved;
}

export function groupWishlistVehicles(
  savedVehicles: readonly VehicleListing[],
): {
  sections: WishlistGroupedSection[];
  counts: Record<WishlistCategoryFilter, number>;
} {
  const uniqueVehicles: VehicleListing[] = [];
  const seenIds = new Set<string>();
  for (const vehicle of savedVehicles) {
    if (!vehicle?.id || seenIds.has(vehicle.id)) {
      continue;
    }
    seenIds.add(vehicle.id);
    uniqueVehicles.push(vehicle);
  }

  const sections: WishlistGroupedSection[] = CATEGORY_SECTIONS.map(
    ({category, heading}) => ({
      key: category,
      heading,
      filterKey: category,
      vehicles: uniqueVehicles.filter((vehicle) => vehicle.category === category),
    }),
  );

  const uncategorized = uniqueVehicles.filter(
    (vehicle) =>
      vehicle.category !== 'SUV' &&
      vehicle.category !== 'Sedan' &&
      vehicle.category !== 'City',
  );

  if (uncategorized.length > 0) {
    sections.push({
      key: 'Other',
      heading: 'Other Cars',
      filterKey: 'Other',
      vehicles: uncategorized,
    });
  }

  const countFor = (category: VehicleCategory): number =>
    sections.find((section) => section.filterKey === category)?.vehicles.length ??
    0;

  return {
    sections,
    counts: {
      All: uniqueVehicles.length,
      SUV: countFor('SUV'),
      Sedan: countFor('Sedan'),
      City: countFor('City'),
    },
  };
}

export function resolveCategoryAfterRemoval(
  currentCategory: WishlistCategoryFilter,
  remainingVehicles: readonly VehicleListing[],
): WishlistCategoryFilter {
  if (remainingVehicles.length === 0 || currentCategory === 'All') {
    return 'All';
  }

  const hasRemainingInCategory = remainingVehicles.some(
    (vehicle) => vehicle.category === currentCategory,
  );

  return hasRemainingInCategory ? currentCategory : 'All';
}

export function getCategoryEmptyHeading(
  category: Exclude<WishlistCategoryFilter, 'All'>,
): string {
  switch (category) {
    case 'SUV':
      return 'No SUVs saved yet.';
    case 'Sedan':
      return 'No Sedans saved yet.';
    case 'City':
      return 'No City Cars saved yet.';
  }
}

export function formatVehicleDisplay(
  vehicle: Partial<VehicleListing>,
  locationField: 'city' | 'area',
): SafeVehicleDisplay {
  const name = vehicle.name?.trim() || 'Untitled vehicle';

  const locationValue =
    locationField === 'area'
      ? vehicle.area?.trim() || vehicle.city?.trim()
      : vehicle.city?.trim() || vehicle.area?.trim();

  const detailParts = [
    locationValue,
    vehicle.year ? String(vehicle.year) : undefined,
    formatKmCompact(vehicle.kmDriven) ?? undefined,
    vehicle.fuel?.trim(),
  ].filter((part): part is string => Boolean(part));

  const details = detailParts.length > 0 ? detailParts.join(' · ') : null;
  const priceAmount = vehicle.priceAmount?.trim() || null;

  return {
    name,
    details,
    priceAmount,
  };
}
