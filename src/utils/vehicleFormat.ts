import type {VehicleListing} from '../types/vehicle';

const KM_FORMAT = new Intl.NumberFormat('en-IN');

/** "32,400 km" (Indian digit grouping). Null when unknown. */
export function formatKm(km: number | undefined): string | null {
  return km === undefined || !Number.isFinite(km) || km < 0
    ? null
    : `${KM_FORMAT.format(Math.round(km))} km`;
}

/** Compact form for small cards: "32k km", "850 km", "1.2L km". */
export function formatKmCompact(km: number | undefined): string | null {
  if (km === undefined || !Number.isFinite(km) || km < 0) return null;
  if (km < 1000) return `${Math.round(km)} km`;
  if (km < 100000) return `${Math.round(km / 1000)}k km`;
  return `${(km / 100000).toFixed(1).replace(/\.0$/, '')}L km`;
}

/** "1st owner", "2nd owner", "3rd owner", "4th owner". */
export function formatOwners(owners: number | undefined): string | null {
  if (owners === undefined || !Number.isInteger(owners) || owners < 1) return null;
  const suffix =
    owners % 100 >= 11 && owners % 100 <= 13
      ? 'th'
      : ({1: 'st', 2: 'nd', 3: 'rd'} as Record<number, string>)[owners % 10] ?? 'th';
  return `${owners}${suffix} owner`;
}

/** Price in lakh parsed from "₹12.45 L". Null when it can't be read. */
export function priceInLakh(vehicle: Pick<VehicleListing, 'priceAmount'>): number | null {
  const value = Number.parseFloat(vehicle.priceAmount.replace(/[^\d.]/g, ''));
  return Number.isFinite(value) ? value : null;
}
