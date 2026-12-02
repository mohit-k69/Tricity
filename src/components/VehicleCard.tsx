import {Heart, Star} from 'lucide-react';
import type {VehicleListing} from '../types/vehicle';

interface VehicleCardProps {
  vehicle: VehicleListing;
  isWishlisted: boolean;
  onToggleWishlist: (vehicleId: string) => void;
  /** `carousel`: fixed width for the sideways row. `grid`: fills its grid cell. */
  layout?: 'carousel' | 'grid';
}

export function VehicleCard({
  vehicle,
  isWishlisted,
  onToggleWishlist,
  layout = 'carousel',
}: VehicleCardProps) {
  return (
    <article
      className={
        layout === 'grid'
          ? 'w-full min-w-0'
          : 'w-[clamp(154px,40vw,172px)] shrink-0 snap-start'
      }
    >
      {/* Empty square 1:1 image placeholder with overlays */}
      <div className="relative aspect-square w-full overflow-hidden rounded-[20px] bg-[#efefef]">
        {vehicle.badge ? (
          <span className="pointer-events-none absolute left-2.5 top-2.5 max-w-[calc(100%-54px)] truncate rounded-full bg-white/95 px-2.5 py-1 text-[10.5px] font-semibold leading-none tracking-[-0.01em] text-ink-primary shadow-[0_1px_4px_rgba(0,0,0,0.08)]">
            {vehicle.badge}
          </span>
        ) : null}

        <button
          type="button"
          aria-pressed={isWishlisted}
          aria-label={
            isWishlisted
              ? `Remove ${vehicle.name} from Wishlist`
              : `Save ${vehicle.name} to Wishlist`
          }
          onClick={() => onToggleWishlist(vehicle.id)}
          className="absolute right-[2px] top-[2px] flex h-[44px] w-[44px] items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-coral/45"
        >
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full bg-white/95 shadow-[0_1px_4px_rgba(0,0,0,0.08)] transition-transform duration-150 active:scale-90 ${
              isWishlisted ? 'text-brand-coral' : 'text-ink-primary'
            }`}
          >
            <Heart
              className={`h-[15px] w-[15px] ${
                isWishlisted ? 'fill-brand-coral' : 'fill-none'
              }`}
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </span>
        </button>
      </div>

      {/* Vehicle information hierarchy beneath the image */}
      <div className="mt-2.5 flex flex-col gap-0.5 px-0.5">
        {/* Row 1: Vehicle name (left) + star rating (right) */}
        <div className="flex items-center justify-between gap-2">
          <h3 className="min-w-0 truncate text-[14px] font-semibold leading-[1.3] tracking-[-0.01em] text-ink-primary">
            {vehicle.name}
          </h3>
          <span
            aria-label={`Rated ${vehicle.rating} out of 5`}
            className="flex shrink-0 items-center gap-0.5 text-[12.5px] font-medium leading-none tabular-nums text-ink-primary"
          >
            <Star
              className="h-[11px] w-[11px] shrink-0 fill-ink-primary text-ink-primary"
              aria-hidden="true"
            />
            <span>{vehicle.rating}</span>
          </span>
        </div>

        {/* Row 2: Location, fuel type, transmission */}
        <p className="truncate text-[12px] font-normal leading-[1.35] text-ink-secondary">
          {vehicle.area} · {vehicle.fuel} · {vehicle.transmission}
        </p>

        {/* Row 3: Price */}
        <p className="mt-1 truncate text-[13px] leading-[1.3] tabular-nums">
          <span className="font-semibold text-ink-primary">{vehicle.priceAmount}</span>{' '}
          <span className="text-[12px] font-normal text-ink-secondary">total</span>
        </p>
      </div>
    </article>
  );
}
