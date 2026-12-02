import {Sparkles} from 'lucide-react';

interface RizzAiScreenProps {
  onExploreCars: () => void;
}

/**
 * Placeholder for the Rizz AI assistant tab. The tab button used to do nothing;
 * this screen makes it clear the feature is on its way.
 */
export function RizzAiScreen({onExploreCars}: RizzAiScreenProps) {
  return (
    <>
      <header className="bg-white px-4 pb-3 pt-[calc(20px+env(safe-area-inset-top,0px))]">
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink-primary">
          Rizz AI
        </h1>
        <p className="mt-1 text-[14px] font-normal leading-relaxed text-ink-secondary">
          Your personal car-buying assistant.
        </p>
      </header>

      <main
        aria-label="Rizz AI"
        className="flex flex-1 flex-col items-center justify-center bg-white px-6 pb-[calc(88px+env(safe-area-inset-bottom,0px))] pt-6 text-center"
      >
        <div
          aria-hidden="true"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-pill text-brand-coral"
        >
          <Sparkles className="h-6 w-6" strokeWidth={1.75} />
        </div>

        <h2 className="mt-4 text-[18px] font-semibold leading-snug tracking-[-0.015em] text-ink-primary">
          Coming soon
        </h2>

        <p className="mt-1.5 max-w-[280px] text-[14px] font-normal leading-relaxed text-ink-secondary">
          Ask Rizz AI to compare cars, check prices across Chandigarh, Panchkula
          and Mohali, and find the right fit for your budget.
        </p>

        <button
          type="button"
          onClick={onExploreCars}
          className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-[14px] font-semibold text-brand-coral transition-all duration-150 hover:bg-brand-coral/5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-coral/35"
        >
          Explore Cars
        </button>
      </main>
    </>
  );
}
