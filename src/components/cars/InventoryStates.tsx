import {CarFront, WifiOff} from 'lucide-react';
import {RetryButton} from '../ui/Button';
import {IconCircle} from '../ui/IconCircle';

/** Shown when a page of cars couldn't be loaded. */
export function InventoryError({
  onRetry,
  isRetrying,
  compact = false,
}: {
  onRetry: () => void;
  isRetrying: boolean;
  /** Inline version for a carousel row. */
  compact?: boolean;
}) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-center text-center ${compact ? 'px-6 py-6' : 'px-8 py-16'}`}
    >
      {compact ? null : <IconCircle icon={WifiOff} />}
      <h2
        className={`font-semibold tracking-[-0.015em] text-ink-primary ${
          compact ? 'text-[15px]' : 'mt-4 text-[18px]'
        }`}
      >
        Couldn't load cars
      </h2>
      <p className="mt-1.5 max-w-[270px] text-[14px] leading-relaxed text-ink-secondary">
        Check your connection and try again.
      </p>
      <RetryButton onRetry={onRetry} isRetrying={isRetrying} className="mt-4" />
    </div>
  );
}

/** Shown when a city has no cars. */
export function InventoryEmpty({
  placeName,
  compact = false,
}: {
  placeName: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <p className="px-4 py-6 text-[14px] leading-relaxed text-ink-secondary">
        No cars in {placeName} right now. New cars are added regularly.
      </p>
    );
  }
  return (
    <div className="flex flex-col items-center px-8 py-16 text-center">
      <IconCircle icon={CarFront} />
      <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink-primary">
        No cars in {placeName} right now
      </h2>
      <p className="mt-1.5 max-w-[270px] text-[14px] leading-relaxed text-ink-secondary">
        New cars are added regularly. Check another city in the meantime.
      </p>
    </div>
  );
}
