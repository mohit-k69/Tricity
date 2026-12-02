import {Heart, Search, Sparkles} from 'lucide-react';
import type {ComponentType} from 'react';
import type {BottomNavTab} from '../types/explore';

interface BottomNavProps {
  activeTab: BottomNavTab;
  onTabPress: (tab: BottomNavTab) => void;
}

interface NavItemConfig {
  id: BottomNavTab;
  label: string;
  icon: ComponentType<{className?: string; strokeWidth?: number; 'aria-hidden'?: boolean}>;
}

const NAV_ITEMS: readonly NavItemConfig[] = [
  {id: 'explore', label: 'Explore', icon: Search},
  {id: 'wishlist', label: 'Wishlist', icon: Heart},
  {id: 'rizz-ai', label: 'Rizz AI', icon: Sparkles},
] as const;

export function BottomNav({activeTab, onTabPress}: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2 border-t border-border-hairline bg-white/95 pb-safe backdrop-blur-md"
    >
      <div className="grid h-[62px] grid-cols-3 items-center px-2">
        {NAV_ITEMS.map(({id, label, icon: Icon}) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onTabPress(id)}
              className={`flex min-h-[48px] w-full flex-col items-center justify-center gap-1 rounded-lg transition-all duration-150 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-coral/35 ${
                isActive ? 'text-brand-coral' : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Icon
                className="h-[22px] w-[22px] shrink-0"
                strokeWidth={isActive ? 2.35 : 1.75}
                aria-hidden={true}
              />
              <span
                className={`whitespace-nowrap text-[11px] leading-none tracking-[-0.01em] ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
