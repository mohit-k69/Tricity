import {AssistantAvatar} from './AssistantAvatar';

/** Three bouncing dots while Rizz AI is writing a reply. */
export function TypingIndicator() {
  return (
    <div className="flex items-center gap-2.5" role="status" aria-label="Rizz AI is typing">
      <AssistantAvatar />
      <span className="flex items-center gap-1 rounded-full bg-surface-pill px-3 py-2.5">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            aria-hidden="true"
            className="animate-typing-dot h-1.5 w-1.5 rounded-full bg-ink-secondary"
            style={{animationDelay: `${delay}ms`}}
          />
        ))}
      </span>
    </div>
  );
}
