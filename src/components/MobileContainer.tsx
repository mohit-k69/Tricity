import type {ReactNode} from 'react';

interface MobileContainerProps {
  children: ReactNode;
}

/**
 * Full-height phone-width app shell. The page itself never scrolls; each
 * screen scrolls inside its own panel so screens can slide side by side.
 */
export function MobileContainer({children}: MobileContainerProps) {
  return (
    <div className="h-dvh w-full overflow-hidden bg-white">
      <div className="relative mx-auto flex h-full w-full max-w-[430px] flex-col bg-white">
        {children}
      </div>
    </div>
  );
}
