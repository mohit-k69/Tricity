import {Bell, UserRound} from 'lucide-react';
import type {ReactNode} from 'react';

interface ExploreTopBarProps {
  hasUnreadNotifications?: boolean;
  onNotificationsPress: () => void;
  onProfilePress: () => void;
}

function CircleIconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border-subtle/85 bg-white text-ink-primary shadow-airbnb-search transition-all duration-150 hover:border-[#c8c8c8] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
    >
      {children}
    </button>
  );
}

export function ExploreTopBar({
  hasUnreadNotifications = false,
  onNotificationsPress,
  onProfilePress,
}: ExploreTopBarProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <CircleIconButton
        label={
          hasUnreadNotifications ? 'Notifications, new updates' : 'Notifications'
        }
        onClick={onNotificationsPress}
      >
        <Bell className="h-[19px] w-[19px]" strokeWidth={2} aria-hidden="true" />
        {hasUnreadNotifications ? (
          <span
            aria-hidden="true"
            className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-brand-coral ring-2 ring-white"
          />
        ) : null}
      </CircleIconButton>

      <h1
        aria-label="rizz ai, Explore"
        className="select-none text-[17px] font-bold lowercase tracking-[-0.03em] text-ink-primary"
      >
        rizz <span className="text-brand-coral">ai</span>
      </h1>

      <CircleIconButton label="Profile" onClick={onProfilePress}>
        <UserRound
          className="h-[19px] w-[19px]"
          strokeWidth={2}
          aria-hidden="true"
        />
      </CircleIconButton>
    </div>
  );
}
