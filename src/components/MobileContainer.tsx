import type {ReactNode} from 'react';

interface MobileContainerProps {
  children: ReactNode;
}

export function MobileContainer({children}: MobileContainerProps) {
  return (
    <div className="min-h-dvh w-full overflow-x-clip bg-white">
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white">
        {children}
      </div>
    </div>
  );
}
