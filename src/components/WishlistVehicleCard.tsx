import {Heart, Star} from 'lucide-react';
import type {VehicleListing} from '../types/vehicle';
import {formatVehicleDisplay} from '../utils/wishlistHelpers';

interface WishlistVehicleCardProps {
  vehicle: VehicleListing;
  onRemove: (vehicleId: string) => void;
}

export function WishlistVehicleCard({
  vehicle,
  onRemove,
}: WishlistVehicleCardProps) {
  const display = formatVehicleDisplay(vehicle, 'city');

  return (
    <article className="min-w-0 w-full">
      {/* Square 1:1 empty image placeholder with top-right wishlist heart */}
      <div className="relative aspect-square w-full overflow-hidden rounded-[20px] bg-[#efefef]">
        <button
          type="button"
          aria-pressed={true}
          aria-label={`Remove ${display.name} from Wishlist`}
          onClick={() => onRemove(vehicle.id)}
          className="absolute right-[2px] top-[2px] flex h-[44px] w-[44px] items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-coral/45"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-brand-coral shadow-[0_1px_4px_rgba(0,0,0,0.08)] transition-transform duration-150 active:scale-90">
            <Heart
              className="h-[15px] w-[15px] fill-brand-coral"
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </span>
        </button>
      </div>

      {/* Vehicle details matching Explore typography and hierarchy */}
      <div className="mt-2.5 flex flex-col gap-0.5 px-0.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="min-w-0 truncate text-[14px] font-semibold leading-[1.3] tracking-[-0.01em] text-ink-primary">
            {display.name}
          </h3>
          {display.rating ? (
            <span
              aria-label={`Rated ${display.rating} out of 5`}
              className="flex shrink-0 items-center gap-0.5 text-[12.5px] font-medium leading-none tabular-nums text-ink-primary"
            >
              <Star
                className="h-[11px] w-[11px] shrink-0 fill-ink-primary text-ink-primary"
                aria-hidden="true"
              />
              <span>{display.rating}</span>
            </span>
          ) : null}
        </div>

        <p className="min-h-[16px] truncate text-[12px] font-normal leading-[1.35] text-ink-secondary">
          {display.details ?? '\u00A0'}
        </p>

        <p className="mt-1 truncate text-[13px] leading-[1.3] tabular-nums">
          {display.priceAmount ? (
            <>
              <span className="font-semibold text-ink-primary">
                {display.priceAmount}
              </span>{' '}
              <span className="text-[12px] font-normal text-ink-secondary">total</span>
            </>
          ) : (
            <span className="font-medium text-ink-secondary">Price on request</span>
          )}
        </p>
      </div>
    </article>
  );
}
