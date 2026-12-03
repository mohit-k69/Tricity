import type {LucideIcon} from 'lucide-react';

/** Large grey circle with an icon, used at the top of empty and error states. */
export function IconCircle({icon: Icon}: {icon: LucideIcon}) {
  return (
    <div
      aria-hidden="true"
      className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-pill text-ink-primary"
    >
      <Icon className="h-6 w-6" strokeWidth={1.75} />
    </div>
  );
}
