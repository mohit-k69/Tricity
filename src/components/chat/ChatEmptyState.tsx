import {Sparkles} from 'lucide-react';

const SUGGESTIONS = [
  'SUVs in Mohali',
  'Cars under ₹8 lakh',
  'Automatic sedans',
  'Electric cars',
] as const;

/** Greeting and suggestion chips shown before the first message. */
export function ChatEmptyState({onPickSuggestion}: {onPickSuggestion: (text: string) => void}) {
  return (
    <div className="animate-fade-up flex flex-col items-center text-center">
      <div
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-pill text-brand"
      >
        <Sparkles className="h-[22px] w-[22px]" strokeWidth={1.75} />
      </div>
      <h1 className="mt-4 text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-primary">
        How can I help you today?
      </h1>
      <p className="mt-1.5 max-w-[280px] text-[14px] leading-relaxed text-ink-secondary">
        Ask about cars across Chandigarh, Panchkula and Mohali.
      </p>

      <div className="mt-6 grid w-full grid-cols-2 gap-2.5">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onPickSuggestion(suggestion)}
            className="min-h-[48px] rounded-2xl border border-border-subtle bg-white px-3 py-2.5 text-left text-[13.5px] font-medium leading-snug text-ink-primary transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}
