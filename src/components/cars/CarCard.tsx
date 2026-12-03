import type {CSSProperties} from 'react';
import type {Car, StockStatus} from '../../types/car';
import {
  carFullName,
  carMetaLine,
  carTitle,
  formatPriceFull,
  formatPriceLakh,
} from '../../utils/carFormat';
import {CarImage} from './CarImage';

interface CarCardProps {
  car: Car;
  /** `carousel`: fixed-width square card for a sideways row. `list`: full-width card for a vertical list. */
  layout?: 'carousel' | 'list';
  onBookTestDrive: (car: Car) => void;
  /** Extra classes / style for the card's entrance animation. */
  className?: string;
  style?: CSSProperties;
}

const BADGE_CLASS =
  'inline-flex max-w-full items-center gap-1 truncate rounded-full bg-white/95 px-2.5 py-1 text-[10.5px] font-semibold leading-none tracking-[-0.01em] shadow-[0_1px_4px_rgba(0,0,0,0.08)]';

const STATUS_LABEL: Record<Exclude<StockStatus, 'available'>, string> = {
  reserved: 'Reserved',
  sold: 'Sold',
};

/**
 * One car: photo (with a Reserved / Sold badge), name, price, one line of
 * year · fuel · gearbox, and Book Test Drive. Used on Explore and in Rizz AI.
 */
export function CarCard({
  car,
  layout = 'carousel',
  onBookTestDrive,
  className = '',
  style,
}: CarCardProps) {
  const isList = layout === 'list';
  const name = carFullName(car);
  const statusLabel = car.stock_status === 'available' ? null : STATUS_LABEL[car.stock_status];

  return (
    <article
      aria-label={name}
      style={style}
      className={`${isList ? 'w-full min-w-0' : 'w-[clamp(154px,40vw,172px)] shrink-0 snap-start'} ${className}`}
    >
      <div className="relative">
        <CarImage
          src={car.image_url}
          alt={name}
          className={`w-full ${isList ? 'aspect-[16/10] rounded-[22px]' : 'aspect-square rounded-[20px]'} ${
            car.stock_status === 'sold' ? 'opacity-70' : ''
          }`}
        />
        {statusLabel ? (
          <span className="pointer-events-none absolute left-2.5 top-2.5 max-w-[calc(100%-20px)]">
            <span className={`${BADGE_CLASS} text-ink-primary`}>{statusLabel}</span>
          </span>
        ) : null}
      </div>

      {isList ? <ListCardDetails car={car} /> : <CompactCardDetails car={car} />}

      <BookTestDriveButton
        carName={name}
        statusLabel={statusLabel}
        compact={!isList}
        onPress={() => onBookTestDrive(car)}
      />
    </article>
  );
}

/** Enabled only for available cars; muted with an explanation otherwise. */
function BookTestDriveButton({
  carName,
  statusLabel,
  compact,
  onPress,
}: {
  carName: string;
  /** "Reserved" / "Sold", or null when the car is available. */
  statusLabel: string | null;
  compact: boolean;
  onPress: () => void;
}) {
  const isAvailable = statusLabel === null;
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={!isAvailable}
      aria-label={
        isAvailable
          ? `Book test drive: ${carName}`
          : `Book test drive unavailable, ${carName} is ${statusLabel.toLowerCase()}`
      }
      title={isAvailable ? undefined : `This car is ${statusLabel.toLowerCase()}`}
      className={
        compact
          ? `mt-2 flex h-9 w-full items-center justify-center rounded-full text-[12.5px] font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
              isAvailable
                ? 'bg-brand/[0.08] text-brand hover:bg-brand/[0.13] active:scale-[0.98]'
                : 'cursor-not-allowed bg-surface-pill text-ink-secondary/70'
            }`
          : `mt-3 flex h-11 w-full items-center justify-center rounded-2xl text-[14px] font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 ${
              isAvailable
                ? 'bg-brand text-white hover:bg-brand/90 active:scale-[0.99]'
                : 'cursor-not-allowed bg-surface-pill text-ink-secondary/70'
            }`
      }
    >
      Book Test Drive
    </button>
  );
}

function Price({car, className}: {car: Car; className: string}) {
  return (
    <p className={className} title={formatPriceFull(car.price_inr)}>
      {formatPriceLakh(car.price_inr)}
    </p>
  );
}

/** Small card (carousel): name, one metadata line, price. */
function CompactCardDetails({car}: {car: Car}) {
  return (
    <div className="mt-2.5 flex flex-col gap-0.5 px-0.5">
      <h3 className="truncate text-[14px] font-semibold leading-[1.3] tracking-[-0.01em] text-ink-primary">
        {carTitle(car)}
      </h3>
      <p className="truncate text-[12px] leading-[1.35] text-ink-secondary">{carMetaLine(car)}</p>
      <Price
        car={car}
        className="mt-1 truncate text-[13px] font-semibold leading-[1.3] tabular-nums text-ink-primary"
      />
    </div>
  );
}

/**
 * Full-width card (city list): the same essentials as the small card, with
 * the price opposite the name. Details live in the booking sheet, not here.
 */
function ListCardDetails({car}: {car: Car}) {
  return (
    <div className="mt-3 flex flex-col gap-1 px-0.5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 truncate text-[16.5px] font-semibold leading-[1.3] tracking-[-0.015em] text-ink-primary">
          {carTitle(car)}
        </h3>
        <Price
          car={car}
          className="shrink-0 text-[17px] font-bold leading-[1.3] tracking-[-0.01em] tabular-nums text-ink-primary"
        />
      </div>
      <p className="truncate text-[13px] leading-[1.35] text-ink-secondary">{carMetaLine(car)}</p>
    </div>
  );
}
