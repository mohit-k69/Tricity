import {Bell, UserRound} from 'lucide-react';
import type {ReactNode} from 'react';

interface ExploreTopBarProps {
  hasUnreadNotifications?: boolean;
  /** Initials of the signed-in user; shows a generic icon for guests. */
  profileInitials?: string | null;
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
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border-subtle/85 bg-white text-ink-primary shadow-search transition-all duration-150 hover:border-[#c8c8c8] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
    >
      {children}
    </button>
  );
}

export function ExploreTopBar({
  hasUnreadNotifications = false,
  profileInitials = null,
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
            className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-brand ring-2 ring-white"
          />
        ) : null}
      </CircleIconButton>

      <h1
        aria-label="Tricity Auto"
        className="select-none truncate text-[18px] font-bold tracking-[-0.03em] text-ink-primary"
      >
        Tricity <span className="text-brand">Auto</span>
      </h1>

      <CircleIconButton
        label={profileInitials ? 'Profile, signed in' : 'Profile, sign in'}
        onClick={onProfilePress}
      >
        {profileInitials ? (
          <span
            aria-hidden="true"
            className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-brand text-[13px] font-semibold text-white"
          >
            {profileInitials}
          </span>
        ) : (
          <UserRound className="h-[19px] w-[19px]" strokeWidth={2} aria-hidden="true" />
        )}
      </CircleIconButton>
    </div>
  );
}
