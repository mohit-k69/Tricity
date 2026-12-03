import {Sparkles} from 'lucide-react';

const SUGGESTIONS = [
  'SUVs in Mohali',
  'Cars under ₹8 lakh',
  'Automatic sedans',
  'Electric cars',
] as const;

/** Rizz's introduction, shown before the first message. */
const RIZZ_GREETING = {
  title: "Hi, I'm Rizz",
  role: "Tricity AutoHub's AI buying advisor",
  description: [
    'I compare cars across Chandigarh, Mohali and Panchkula, and explain our financing, trade-in and warranty policies.',
    "When one catches your eye, I'll help you book a test drive.",
  ],
} as const;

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
        {RIZZ_GREETING.title}
      </h1>
      <p className="mt-1 text-[13.5px] font-medium text-brand">{RIZZ_GREETING.role}</p>
      <p className="mt-2 max-w-[300px] text-pretty text-[14px] leading-relaxed text-ink-secondary">
        {RIZZ_GREETING.description.join(' ')}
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
