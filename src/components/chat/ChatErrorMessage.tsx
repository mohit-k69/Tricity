import {RetryButton} from '../ui/Button';
import {AssistantAvatar} from './AssistantAvatar';

/** A failed reply, with a way to ask again. */
export function ChatErrorMessage({
  text,
  isRetrying,
  onRetry,
}: {
  text: string;
  isRetrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="flex gap-2.5">
      <AssistantAvatar />
      <div role="alert" className="min-w-0 flex-1 rounded-2xl bg-danger/[0.05] px-3.5 py-3">
        <p className="text-[14px] leading-relaxed text-ink-primary">{text}</p>
        <RetryButton onRetry={onRetry} isRetrying={isRetrying} size="sm" className="mt-2.5" />
      </div>
    </div>
  );
}
