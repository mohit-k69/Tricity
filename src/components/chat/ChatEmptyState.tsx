import {Sparkles} from 'lucide-react';

/**
 * The starting options. An option with `prompt` asks Rizz that question in the
 * chat; one with `comingSoon` only shows a note until its flow is built.
 */
type StartOption = {id: string; label: string} & (
  {prompt: string; comingSoon?: never} | {comingSoon: string; prompt?: never}
);

const START_OPTIONS: readonly StartOption[] = [
  {id: 'car-journey', label: 'Begin your car journey', prompt: 'Help me find the right car'},
  {
    id: 'manage-bookings',
    label: 'Manage Bookings',
    comingSoon: 'Managing bookings here is coming soon.',
  },
];

/**
 * Shown before the first message: Rizz's greeting in the middle, and two small
 * starting options at the bottom left, just above the message box.
 */
export function ChatEmptyState({
  onPickSuggestion,
  onShowMessage,
}: {
  onPickSuggestion: (text: string) => void;
  onShowMessage: (text: string) => void;
}) {
  return (
    <div className="animate-fade-up flex flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div
          aria-hidden="true"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-pill text-brand"
        >
          <Sparkles className="h-6 w-6" strokeWidth={1.75} />
        </div>
        <h1 className="mt-4 text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink-primary">
          Hi, I&rsquo;m Rizz
        </h1>
        <p className="mt-1 text-[14px] text-ink-secondary">How can I help you today?</p>
      </div>

      <ul aria-label="Get started" className="mt-6 flex flex-col items-start gap-2">
        {START_OPTIONS.map((option) => (
          <li key={option.id}>
            <button
              type="button"
              onClick={() =>
                option.prompt !== undefined
                  ? onPickSuggestion(option.prompt)
                  : onShowMessage(option.comingSoon)
              }
              className="whitespace-nowrap rounded-full border border-brand/20 bg-brand/[0.08] px-2.5 py-1.5 text-[12px] font-semibold text-brand transition-all duration-150 hover:border-brand/35 hover:bg-brand/[0.14] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            >
              {option.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
