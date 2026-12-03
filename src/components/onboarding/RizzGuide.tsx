import {Pointer, Sparkles, X} from 'lucide-react';
import {useEffect, useRef} from 'react';
import {useLatestRef} from '../../hooks/useLatestRef';

interface RizzGuideProps {
  onTryRizzAi: () => void;
  onDismiss: () => void;
}

/** Height of the bottom navigation bar, including the phone's safe area. */
const NAV_HEIGHT = 'calc(62px + env(safe-area-inset-bottom, 0px))';

/**
 * One-time coach mark for first-time visitors (e.g. a hiring manager): a
 * light blur over the app with the Rizz AI tab left sharp and ringed, and a
 * hand moving down towards it. The tab itself stays tappable through the gap.
 */
export function RizzGuide({onTryRizzAi, onDismiss}: RizzGuideProps) {
  const tryButtonRef = useRef<HTMLButtonElement>(null);
  const onDismissRef = useLatestRef(onDismiss);

  useEffect(() => {
    tryButtonRef.current?.focus({preventScroll: true});
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismissRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onDismissRef]);

  const blurLayer =
    'pointer-events-auto absolute bg-white/40 backdrop-blur-[3px] [-webkit-backdrop-filter:blur(3px)]';

  return (
    <div
      role="dialog"
      aria-labelledby="rizz-guide-title"
      aria-describedby="rizz-guide-text"
      // The root lets taps through so the real Rizz AI tab in the gap stays tappable;
      // only the blur layers and the card catch pointer events.
      className="animate-fade-in pointer-events-none absolute inset-0 z-50"
    >
      {/* Blur everything except the Rizz AI tab. Tapping the blur dismisses. */}
      <div
        aria-hidden="true"
        onClick={onDismiss}
        className={`${blurLayer} inset-x-0 top-0`}
        style={{bottom: NAV_HEIGHT}}
      />
      <div
        aria-hidden="true"
        onClick={onDismiss}
        className={`${blurLayer} bottom-0 left-0 w-1/2`}
        style={{height: NAV_HEIGHT}}
      />

      {/* Ring around the Rizz AI tab. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 flex h-[62px] w-1/2 items-center justify-center"
        style={{bottom: 'env(safe-area-inset-bottom, 0px)'}}
      >
        <span className="animate-guide-ring h-[54px] w-[112px] rounded-2xl border-2 border-brand" />
      </div>

      {/* Hand moving down towards the tab. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-3/4 -translate-x-1/2"
        style={{bottom: `calc(${NAV_HEIGHT} + 4px)`}}
      >
        <div className="animate-guide-hand">
          <Pointer
            className="h-11 w-11 rotate-180 fill-white text-ink-primary drop-shadow-[0_4px_10px_rgba(0,0,0,0.18)]"
            strokeWidth={1.6}
          />
        </div>
      </div>

      {/* Message card. */}
      <div
        className="animate-fade-up pointer-events-auto absolute inset-x-4 rounded-3xl bg-white p-5 shadow-[0_12px_40px_rgba(0,0,0,0.16)]"
        style={{bottom: `calc(${NAV_HEIGHT} + 76px)`}}
      >
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close guide"
          className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-pill hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
        >
          <X className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
        </button>

        <span
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-brand/10 text-brand"
        >
          <Sparkles className="h-5 w-5" strokeWidth={2} />
        </span>
        <h2
          id="rizz-guide-title"
          className="mt-3 text-[19px] font-semibold tracking-[-0.02em] text-ink-primary"
        >
          Try Rizz AI
        </h2>
        <p id="rizz-guide-text" className="mt-1 text-[14px] leading-relaxed text-ink-secondary">
          The RAG assistant behind this app. Ask it about cars, prices or dealer policies across
          Chandigarh, Panchkula and Mohali.
        </p>

        <div className="mt-4 flex gap-2.5">
          <button
            ref={tryButtonRef}
            type="button"
            onClick={onTryRizzAi}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-brand text-[15px] font-semibold text-white transition-all duration-150 hover:bg-brand/90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2"
          >
            Try Rizz AI
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="flex h-12 items-center justify-center rounded-2xl px-4 text-[15px] font-semibold text-ink-primary transition-colors hover:bg-surface-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
