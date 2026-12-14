import {Sparkles} from 'lucide-react';

/**
 * The starting options. An option with `prompt` asks Rizz that question in the
 * chat; one with `comingSoon` only shows a note until its flow is built.
 */
type StartOption = {id: string; label: string} & (
  {prompt: string; comingSoon?: never} | {comingSoon: string; prompt?: never}
);

const START_OPTIONS: readonly StartOption[] = [
  // Split by hand: it can't fit on one line within 35% of the chat width, and a
  // hand-made break lets the button shrink to its text.
  {id: 'car-journey', label: 'Begin your\ncar journey', prompt: 'Help me find the right car'},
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
          // The list sits inside the chat's 16px side padding, so 35% + 10px
          // keeps each option just under 35% of the full chat width.
          <li key={option.id} className="max-w-[calc(35%+10px)]">
            <button
              type="button"
              onClick={() =>
                option.prompt !== undefined
                  ? onPickSuggestion(option.prompt)
                  : onShowMessage(option.comingSoon)
              }
              className="rounded-[18px] border border-border-subtle bg-white px-3 py-2 text-left whitespace-pre-line text-[12.5px] font-medium leading-snug text-ink-primary shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
            >
              {option.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
