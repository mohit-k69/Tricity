import type {QuickReply, QuickReplySelection} from '../../types/chat';

/**
 * Answer buttons for Rizz's question, under its newest reply. Tapping one
 * sends its label as the customer's message (the composer stays available
 * for a typed answer instead).
 */
export function QuickReplies({
  replies,
  onPick,
}: {
  replies: readonly QuickReply[];
  onPick: (text: string, selection: QuickReplySelection) => void;
}) {
  return (
    <div className="mt-2.5 pl-[38px]">
      <ul aria-label="Suggested answers" className="flex flex-wrap gap-2">
        {replies.map((reply) => (
          <li key={`${reply.slot}:${reply.value}`}>
            <button
              type="button"
              onClick={() => onPick(reply.label, {slot: reply.slot, value: reply.value})}
              className="min-h-[38px] rounded-full border border-border-subtle bg-white px-3.5 py-2 text-left text-[13.5px] font-medium leading-snug text-ink-primary transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
            >
              {reply.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
