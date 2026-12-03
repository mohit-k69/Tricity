import {Sparkles} from 'lucide-react';

/** Small Rizz AI badge beside each reply. */
export function AssistantAvatar() {
  return (
    <span
      aria-hidden="true"
      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand"
    >
      <Sparkles className="h-[15px] w-[15px]" strokeWidth={2} />
    </span>
  );
}
