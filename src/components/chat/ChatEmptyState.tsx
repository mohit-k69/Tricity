import {CalendarClock, CarFront, ChevronRight, Repeat, Sparkles, Wallet} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';

/**
 * The starting options. An option with `prompt` asks Rizz that question in the
 * chat; one with `comingSoon` only shows a note until its flow is built.
 */
type StartOption = {
  id: string;
  title: string;
  hint: string;
  icon: LucideIcon;
} & ({prompt: string; comingSoon?: never} | {comingSoon: string; prompt?: never});

const START_OPTIONS: readonly StartOption[] = [
  {
    id: 'car-discovery',
    title: 'Start car discovery journey',
    hint: 'Find the right car for you',
    icon: CarFront,
    prompt: 'Help me find the right car',
  },
  {
    id: 'manage-appointments',
    title: 'Manage appointments',
    hint: 'Book, cancel or reschedule',
    icon: CalendarClock,
    comingSoon: 'Managing appointments here is coming soon.',
  },
  {
    id: 'trade-in',
    title: 'Value my trade-in',
    hint: 'See how trade-in works',
    icon: Repeat,
    prompt: 'How does trade-in work?',
  },
  {
    id: 'financing',
    title: 'Financing & offers',
    hint: 'EMIs, loans and deals',
    icon: Wallet,
    prompt: 'What financing options do you offer?',
  },
];

/** Rizz's minimal greeting and starting options, shown before the first message. */
export function ChatEmptyState({
  onPickSuggestion,
  onShowMessage,
}: {
  onPickSuggestion: (text: string) => void;
  onShowMessage: (text: string) => void;
}) {
  return (
    <div className="animate-fade-up flex flex-col items-center text-center">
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

      <ul className="mt-7 flex w-full flex-col gap-2.5">
        {START_OPTIONS.map((option) => (
          <li key={option.id}>
            <button
              type="button"
              onClick={() =>
                option.prompt !== undefined
                  ? onPickSuggestion(option.prompt)
                  : onShowMessage(option.comingSoon)
              }
              className="flex w-full items-center gap-3 rounded-2xl border border-border-subtle bg-white px-3.5 py-3 text-left transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
            >
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-pill text-brand"
              >
                <option.icon className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[14.5px] font-medium text-ink-primary">{option.title}</span>
                <span className="text-[12.5px] text-ink-secondary">{option.hint}</span>
              </span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-secondary" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
