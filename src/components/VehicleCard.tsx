import {CalendarCheck, Heart, TrendingUp} from 'lucide-react';
import type {VehicleDemandTag, VehicleListing} from '../types/vehicle';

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

      {/* Name, details and price beneath the image */}
      <div className={`flex flex-col gap-0.5 px-0.5 ${isList ? 'mt-3' : 'mt-2.5'}`}>
        <h3
          className={`truncate font-semibold leading-[1.3] tracking-[-0.01em] text-ink-primary ${
            isList ? 'text-[16px]' : 'text-[14px]'
          }`}
        >
          {vehicle.name}
        </h3>

        <p
          className={`truncate font-normal leading-[1.35] text-ink-secondary ${
            isList ? 'text-[13.5px]' : 'text-[12px]'
          }`}
        >
          {vehicle.area} · {vehicle.fuel} · {vehicle.transmission}
        </p>

        <p
          className={`mt-1 truncate font-semibold leading-[1.3] tabular-nums text-ink-primary ${
            isList ? 'text-[15px]' : 'text-[13px]'
          }`}
        >
          {vehicle.priceAmount}
        </p>
      </div>
    </article>
  );
}
