import type {VehicleListing} from '../types/vehicle';

/** Lower-cases, trims and collapses whitespace so "  Sector  17 " matches "sector 17". */
export function normalizeSearchText(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function buildSearchHaystack(vehicle: VehicleListing): string {
  return normalizeSearchText(
    [
      vehicle.name,
      vehicle.city,
      vehicle.area,
      vehicle.fuel,
      vehicle.transmission,
      vehicle.category === 'City' ? 'city car hatchback' : vehicle.category,
      vehicle.demandTag,
      vehicle.year ? String(vehicle.year) : undefined,
    ]
      .filter(Boolean)
      .join(' '),
  );
}

/**
 * A vehicle matches when every word in the query appears somewhere in its
 * name, city, area, fuel, transmission, category or demand tag.
 * "creta diesel", "sector 17" and "mohali ev" all work. An empty query matches everything.
 */
export function vehicleMatchesQuery(
  vehicle: VehicleListing,
  query: string,
): boolean {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) {
    return true;
  }

  const haystack = buildSearchHaystack(vehicle);
  return normalizedQuery
    .split(' ')
    .every((token) => haystack.includes(token));
}

export function filterVehiclesByQuery(
  vehicles: readonly VehicleListing[],
  query: string,
): VehicleListing[] {
  return vehicles.filter((vehicle) => vehicleMatchesQuery(vehicle, query));
}
