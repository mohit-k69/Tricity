import {CalendarCheck, Fuel, Gauge, Heart, MapPin, Settings2, TrendingUp} from 'lucide-react';
import type {VehicleDemandTag, VehicleListing} from '../types/vehicle';
import {formatKm, formatKmCompact, formatOwners} from '../utils/vehicleFormat';

interface VehicleCardProps {
  vehicle: VehicleListing;
  isWishlisted: boolean;
  onToggleWishlist: (vehicleId: string) => void;
  /** `carousel`: fixed-width square card for a sideways row. `list`: full-width card for a vertical list. */
  layout?: 'carousel' | 'list';
}

const DEMAND_TAG_ICONS: Record<VehicleDemandTag, typeof TrendingUp> = {
  'Most searched': TrendingUp,
  'Most booked': CalendarCheck,
};

export function DemandTag({tag}: {tag: VehicleDemandTag}) {
  const Icon = DEMAND_TAG_ICONS[tag];
  return (
    <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-white/95 px-2.5 py-1 text-[10.5px] font-semibold leading-none tracking-[-0.01em] text-brand shadow-[0_1px_4px_rgba(0,0,0,0.08)]">
      <Icon className="h-[11px] w-[11px] shrink-0" strokeWidth={2.4} aria-hidden="true" />
      {tag}
    </span>
  );
}

export function WishlistHeartButton({
  vehicleName,
  isWishlisted,
  onPress,
}: {
  vehicleName: string;
  isWishlisted: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={isWishlisted}
      aria-label={
        isWishlisted
          ? `Remove ${vehicleName} from Wishlist`
          : `Save ${vehicleName} to Wishlist`
      }
      onClick={onPress}
      className="absolute right-[2px] top-[2px] flex h-[44px] w-[44px] items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/45"
    >
      <span
        className={`flex h-7 w-7 items-center justify-center rounded-full bg-white/95 shadow-[0_1px_4px_rgba(0,0,0,0.08)] transition-transform duration-150 active:scale-90 ${
          isWishlisted ? 'text-brand' : 'text-ink-primary'
        }`}
      >
        <Heart
          className={`h-[15px] w-[15px] ${isWishlisted ? 'fill-brand' : 'fill-none'}`}
          strokeWidth={1.9}
          aria-hidden="true"
        />
      </span>
    </button>
  );
}

export function VehicleCard({
  vehicle,
  isWishlisted,
  onToggleWishlist,
  layout = 'carousel',
}: VehicleCardProps) {
  const isList = layout === 'list';

  return (
    <article
      className={
        isList ? 'w-full min-w-0' : 'w-[clamp(154px,40vw,172px)] shrink-0 snap-start'
      }
    >
      {/* Image placeholder with overlays */}
      <div
        className={`relative w-full overflow-hidden bg-[#efefef] ${
          isList ? 'aspect-[16/10] rounded-[22px]' : 'aspect-square rounded-[20px]'
        }`}
      >
        {vehicle.demandTag ? (
          <span className="pointer-events-none absolute left-2.5 top-2.5 max-w-[calc(100%-54px)]">
            <DemandTag tag={vehicle.demandTag} />
          </span>
        ) : null}

        <WishlistHeartButton
          vehicleName={vehicle.name}
          isWishlisted={isWishlisted}
          onPress={() => onToggleWishlist(vehicle.id)}
        />
      </div>

      {isList ? (
        <ListCardDetails vehicle={vehicle} />
      ) : (
        <CompactCardDetails vehicle={vehicle} />
      )}
    </article>
  );
}

/** Small card (carousel): name, year · km · fuel, price. */
function CompactCardDetails({vehicle}: {vehicle: VehicleListing}) {
  const summary = [
    vehicle.year ? String(vehicle.year) : null,
    formatKmCompact(vehicle.kmDriven),
    vehicle.fuel,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="mt-2.5 flex flex-col gap-0.5 px-0.5">
      <h3 className="truncate text-[14px] font-semibold leading-[1.3] tracking-[-0.01em] text-ink-primary">
        {vehicle.name}
      </h3>
      <p className="truncate text-[12px] leading-[1.35] text-ink-secondary">{summary}</p>
      <p className="mt-1 truncate text-[13px] font-semibold leading-[1.3] tabular-nums text-ink-primary">
        {vehicle.priceAmount}
      </p>
    </div>
  );
}

function SpecChip({icon: Icon, label}: {icon: typeof Gauge; label: string}) {
  return (
    <li className="flex min-w-0 items-center gap-1.5 rounded-full bg-surface-pill px-2.5 py-1.5 text-[12.5px] font-medium leading-none text-ink-primary">
      <Icon className="h-[13px] w-[13px] shrink-0 text-ink-secondary" strokeWidth={2} aria-hidden="true" />
      <span className="truncate">{label}</span>
    </li>
  );
}

/**
 * Full-width card (city list). Price sits opposite the name so both columns
 * carry information; the key used-car facts (km, fuel, gearbox) are chips so
 * they can be compared at a glance while scrolling.
 */
function ListCardDetails({vehicle}: {vehicle: VehicleListing}) {
  const km = formatKm(vehicle.kmDriven);
  const yearAndOwners = [
    vehicle.year ? String(vehicle.year) : null,
    formatOwners(vehicle.owners),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="mt-3 flex flex-col gap-1 px-0.5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 truncate text-[16.5px] font-semibold leading-[1.3] tracking-[-0.015em] text-ink-primary">
          {vehicle.name}
        </h3>
        <p className="shrink-0 text-[17px] font-bold leading-[1.3] tracking-[-0.01em] tabular-nums text-ink-primary">
          {vehicle.priceAmount}
        </p>
      </div>

      <div className="flex items-center justify-between gap-3 text-[13px] leading-[1.35] text-ink-secondary">
        <p className="min-w-0 truncate">{yearAndOwners || '\u00A0'}</p>
        <p className="flex min-w-0 shrink items-center gap-1">
          <MapPin className="h-[13px] w-[13px] shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="truncate">{vehicle.area}</span>
        </p>
      </div>

      <ul aria-label="Key specs" className="mt-1.5 flex flex-wrap gap-1.5">
        {km ? <SpecChip icon={Gauge} label={km} /> : null}
        <SpecChip icon={Fuel} label={vehicle.fuel} />
        <SpecChip icon={Settings2} label={vehicle.transmission === 'Auto' ? 'Automatic' : 'Manual'} />
      </ul>
    </div>
  );
}
