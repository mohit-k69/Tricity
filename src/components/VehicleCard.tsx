import {CalendarCheck, CarFront, Fuel, Gauge, MapPin, Settings2, TrendingUp, Users} from 'lucide-react';
import {useState} from 'react';
import type {Car} from '../types/car';
import type {VehicleDemandTag} from '../types/vehicle';
import {
  carFullName,
  carTitle,
  formatEfficiency,
  formatPriceFull,
  formatPriceLakh,
} from '../utils/carFormat';

interface VehicleCardProps {
  car: Car;
  /** `carousel`: fixed-width square card for a sideways row. `list`: full-width card for a vertical list. */
  layout?: 'carousel' | 'list';
  onBookTestDrive: (car: Car) => void;
}

const DEMAND_TAG_ICONS: Record<VehicleDemandTag, typeof TrendingUp> = {
  'Most searched': TrendingUp,
  'Most booked': CalendarCheck,
};

const BADGE_CLASS =
  'inline-flex max-w-full items-center gap-1 truncate rounded-full bg-white/95 px-2.5 py-1 text-[10.5px] font-semibold leading-none tracking-[-0.01em] shadow-[0_1px_4px_rgba(0,0,0,0.08)]';

export function DemandTag({tag}: {tag: VehicleDemandTag}) {
  const Icon = DEMAND_TAG_ICONS[tag];
  return (
    <span className={`${BADGE_CLASS} text-brand`}>
      <Icon className="h-[11px] w-[11px] shrink-0" strokeWidth={2.4} aria-hidden="true" />
      {tag}
    </span>
  );
}

const STATUS_LABEL = {reserved: 'Reserved', sold: 'Sold'} as const;

/** Car photo, or the grey placeholder when there is no image or it fails to load. */
export function CarImage({
  src,
  alt,
  className = '',
}: {
  src: string | null;
  alt: string;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  return (
    <div className={`relative overflow-hidden bg-[#efefef] ${className}`}>
      {showImage ? (
        <img
          src={src!}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div role="img" aria-label={alt} className="flex h-full w-full items-center justify-center">
          <CarFront className="h-1/3 max-h-10 w-1/3 max-w-10 text-[#cfcfcf]" strokeWidth={1.5} aria-hidden="true" />
        </div>
      )}
    </div>
  );
}

export function VehicleCard({car, layout = 'carousel', onBookTestDrive}: VehicleCardProps) {
  const isList = layout === 'list';
  const isAvailable = car.stock_status === 'available';
  const statusLabel = car.stock_status === 'available' ? null : STATUS_LABEL[car.stock_status];

  return (
    <article
      aria-label={carFullName(car)}
      className={isList ? 'w-full min-w-0' : 'w-[clamp(154px,40vw,172px)] shrink-0 snap-start'}
    >
      <div className="relative">
        <CarImage
          src={car.image_url}
          alt={carFullName(car)}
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
        car={car}
        isAvailable={isAvailable}
        statusLabel={statusLabel}
        compact={!isList}
        onPress={() => onBookTestDrive(car)}
      />
    </article>
  );
}

function BookTestDriveButton({
  car,
  isAvailable,
  statusLabel,
  compact,
  onPress,
}: {
  car: Car;
  isAvailable: boolean;
  statusLabel: string | null;
  compact: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={!isAvailable}
      aria-label={
        isAvailable
          ? `Book test drive: ${carFullName(car)}`
          : `Book test drive unavailable, ${carFullName(car)} is ${statusLabel?.toLowerCase()}`
      }
      title={isAvailable ? undefined : `This car is ${statusLabel?.toLowerCase()}`}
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

/** Small card (carousel): name, year · fuel · efficiency, price. */
function CompactCardDetails({car}: {car: Car}) {
  const summary = [car.year ? String(car.year) : null, car.fuel_type, formatEfficiency(car)]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="mt-2.5 flex flex-col gap-0.5 px-0.5">
      <h3 className="truncate text-[14px] font-semibold leading-[1.3] tracking-[-0.01em] text-ink-primary">
        {carTitle(car)}
      </h3>
      <p className="truncate text-[12px] leading-[1.35] text-ink-secondary">{summary}</p>
      <Price
        car={car}
        className="mt-1 truncate text-[13px] font-semibold leading-[1.3] tabular-nums text-ink-primary"
      />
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
 * carry information; the key facts (efficiency, fuel, gearbox, seats) are
 * chips so they can be compared at a glance while scrolling.
 */
function ListCardDetails({car}: {car: Car}) {
  const efficiency = formatEfficiency(car);
  const variantAndYear = [car.variant, car.year ? String(car.year) : null].filter(Boolean).join(' · ');
  const location = [car.sector_location, car.city].filter(Boolean).join(', ');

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

      <div className="flex items-center justify-between gap-3 text-[13px] leading-[1.35] text-ink-secondary">
        <p className="min-w-0 truncate">{variantAndYear || ' '}</p>
        <p className="flex min-w-0 shrink items-center gap-1">
          <MapPin className="h-[13px] w-[13px] shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="truncate">{location}</span>
        </p>
      </div>

      <ul aria-label="Key specs" className="mt-1.5 flex flex-wrap gap-1.5">
        {efficiency ? <SpecChip icon={Gauge} label={efficiency} /> : null}
        <SpecChip icon={Fuel} label={car.fuel_type} />
        {car.transmission ? <SpecChip icon={Settings2} label={car.transmission} /> : null}
        {car.seating_capacity ? <SpecChip icon={Users} label={`${car.seating_capacity} seats`} /> : null}
      </ul>

      {car.summary_description ? (
        <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-secondary">
          {car.summary_description}
        </p>
      ) : null}
    </div>
  );
}
