import type {ReactNode} from 'react';

interface MobileContainerProps {
  children: ReactNode;
}

/** Overlays (bottom sheets) render into this layer so they stay inside the app frame. */
export const SHEET_LAYER_ID = 'app-sheet-layer';
/** The app content; made inert while a sheet is open. */
export const APP_CONTENT_ID = 'app-content';

/**
 * Full-height phone-width app shell. The page itself never scrolls; each
 * screen scrolls inside its own panel so screens can slide side by side.
 * On wide screens the frame gets a soft edge so the app's boundary is clear.
 */
export function MobileContainer({children}: MobileContainerProps) {
  return (
    <div className="h-dvh w-full overflow-hidden bg-white min-[480px]:bg-[#f3f1ee]">
      <div className="relative mx-auto h-full w-full max-w-[430px] overflow-hidden bg-white min-[480px]:shadow-[0_0_0_1px_rgba(0,0,0,0.04),0_10px_40px_rgba(0,0,0,0.08)]">
        <div id={APP_CONTENT_ID} className="flex h-full w-full flex-col">
          {children}
        </div>
        <div id={SHEET_LAYER_ID} className="pointer-events-none absolute inset-0 z-[60]" />
      </div>
    </div>
  );
}
