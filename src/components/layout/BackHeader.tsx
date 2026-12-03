import {ArrowLeft} from 'lucide-react';
import type {ReactNode} from 'react';

interface BackHeaderProps {
  title: string;
  subtitle?: ReactNode;
  onBack: () => void;
  backLabel?: string;
  /** Shows a hairline under the header once content scrolls beneath it. */
  isScrolled?: boolean;
}

/** Sticky header for pushed screens (city list, notifications) with a back arrow. */
export function BackHeader({
  title,
  subtitle,
  onBack,
  backLabel = 'Back to Explore',
  isScrolled = false,
}: BackHeaderProps) {
  return (
    <header
      className={`sticky top-0 z-30 flex items-center gap-3 border-b bg-white px-4 pb-3 pt-[calc(14px+env(safe-area-inset-top,0px))] transition-colors duration-150 ${
        isScrolled ? 'border-border-hairline' : 'border-transparent'
      }`}
    >
      <button
        type="button"
        onClick={onBack}
        aria-label={backLabel}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border-subtle/85 bg-white text-ink-primary shadow-search transition-all duration-150 hover:border-border-emphasis active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
      >
        <ArrowLeft className="h-[19px] w-[19px]" strokeWidth={2.1} aria-hidden="true" />
      </button>
      <div className="min-w-0">
        <h1 className="truncate text-[19px] font-semibold leading-tight tracking-[-0.02em] text-ink-primary">
          {title}
        </h1>
        {subtitle ? (
          <p className="truncate text-[13px] leading-snug text-ink-secondary">{subtitle}</p>
        ) : null}
      </div>
    </header>
  );
}
