import {CarFront, RotateCw, WifiOff} from 'lucide-react';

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
      {compact ? null : (
        <div
          aria-hidden="true"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-pill text-ink-primary"
        >
          <WifiOff className="h-6 w-6" strokeWidth={1.75} />
        </div>
      )}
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
      <button
        type="button"
        onClick={onRetry}
        disabled={isRetrying}
        className="mt-4 flex min-h-[40px] items-center gap-1.5 rounded-full border border-border-subtle bg-white px-4 text-[13.5px] font-semibold text-ink-primary transition-all duration-150 hover:border-[#b0b0b0] active:scale-[0.97] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
      >
        <RotateCw
          className={`h-[14px] w-[14px] ${isRetrying ? 'animate-spin' : ''}`}
          strokeWidth={2.2}
          aria-hidden="true"
        />
        Try again
      </button>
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
      <div
        aria-hidden="true"
        className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-pill text-ink-primary"
      >
        <CarFront className="h-6 w-6" strokeWidth={1.75} />
      </div>
      <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink-primary">
        No cars in {placeName} right now
      </h2>
      <p className="mt-1.5 max-w-[270px] text-[14px] leading-relaxed text-ink-secondary">
        New cars are added regularly. Check another city in the meantime.
      </p>
    </div>
  );
}
