import {CarFront} from 'lucide-react';
import {useState} from 'react';
import type {Car, StockStatus} from '../../types/car';
import {carFullName, carYearTitle, formatPriceLakh} from '../../utils/carFormat';

/** The most cars shown inside voice mode; the rest are in the chat. */
export const MAX_VOICE_CARS = 3;

const STATUS_LABEL: Record<StockStatus, string> = {
  available: 'Available',
  reserved: 'Reserved',
  sold: 'Sold',
};

/**
 * The cars from Rizz's reply, inside the voice scene: compact glass rows
 * (photo, name, fuel and gearbox, price) that fit under the sphere. Tapping
 * one books a test drive, like Book Test Drive on the chat's cards.
 */
export function VoiceCarOptions({
  cars,
  onBookTestDrive,
  onSeeAll,
}: {
  cars: readonly Car[];
  onBookTestDrive: (car: Car) => void;
  onSeeAll: () => void;
}) {
  const shown = cars.slice(0, MAX_VOICE_CARS);
  const more = cars.length - shown.length;

  return (
    <div className="w-full max-w-[360px]">
      <ul aria-label="Cars Rizz found" className="space-y-2">
        {shown.map((car, index) => {
          const available = car.stock_status === 'available';
          const name = carFullName(car);
          const price = formatPriceLakh(car.price_inr);
          const details = [car.fuel_type, car.transmission?.trim(), car.city]
            .filter(Boolean)
            .join(' · ');
          return (
            <li
              key={car.id}
              className="animate-voice-card"
              style={{animationDelay: `${120 + index * 80}ms`}}
            >
              <button
                type="button"
                disabled={!available}
                onClick={() => onBookTestDrive(car)}
                aria-label={
                  available
                    ? `Book a test drive: ${name}${price ? `, ${price}` : ''}`
                    : `${name} is ${STATUS_LABEL[car.stock_status].toLowerCase()}`
                }
                className="flex w-full items-center gap-3 rounded-[18px] border border-white/12 bg-white/[0.08] p-2 pr-3 text-left backdrop-blur-md transition-[background-color,transform] duration-150 hover:bg-white/[0.14] active:scale-[0.985] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <CarThumb car={car} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-semibold tracking-[-0.01em] text-white">
                    {carYearTitle(car)}
                  </span>
                  <span className="mt-0.5 block truncate text-[12.5px] text-white/60">
                    {details}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {price ? (
                    <span className="text-[14px] font-semibold text-white">{price}</span>
                  ) : null}
                  <span
                    className={`rounded-full px-2.5 py-[3px] text-[11.5px] font-semibold ${
                      available ? 'bg-white text-[#1a120e]' : 'bg-white/15 text-white/80'
                    }`}
                  >
                    {available ? 'Test drive' : STATUS_LABEL[car.stock_status]}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {more > 0 ? (
        <button
          type="button"
          onClick={onSeeAll}
          className="animate-voice-card mx-auto mt-2.5 block rounded-full px-3 py-1.5 text-[13px] font-semibold text-white/75 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          style={{animationDelay: `${120 + shown.length * 80}ms`}}
        >
          See all {cars.length} in chat
        </button>
      ) : null}
    </div>
  );
}

/** The car's photo, or a car icon on glass when there is none. */
function CarThumb({car}: {car: Car}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = car.image_url;
  const showImage = Boolean(src) && failedSrc !== src;
  return (
    <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-white/10">
      {showImage && src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-cover"
        />
      ) : (
        <CarFront className="h-6 w-6 text-white/70" strokeWidth={1.6} aria-hidden="true" />
      )}
    </span>
  );
}
