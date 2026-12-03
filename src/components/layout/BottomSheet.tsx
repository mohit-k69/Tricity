import {useEffect, useRef, useState, type ReactNode, type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {useLatestRef} from '../../hooks/useLatestRef';
import {APP_CONTENT_ID, SHEET_LAYER_ID} from './MobileContainer';

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  /** id of the element that names the sheet (its heading). */
  labelledBy: string;
  /** Element to focus when the sheet opens; defaults to the first focusable. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

const EXIT_MS = 200;
const SHEET_HISTORY_KEY = 'tricityBottomSheet';
const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

/**
 * Sheet that slides up from the bottom over a dimmed backdrop. Closes on
 * backdrop tap, Escape, or the phone's back gesture (it adds its own
 * history entry, so Back closes only the sheet, not the screen under it).
 */
export function BottomSheet({
  isOpen,
  onClose,
  labelledBy,
  initialFocusRef,
  children,
}: BottomSheetProps) {
  // Stay mounted briefly after closing so the sheet can slide back down.
  const [isMounted, setIsMounted] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useLatestRef(onClose);
  // Read once, when the sheet opens.
  const initialFocus = useLatestRef(initialFocusRef);

  // Opening (or reopening mid-slide): show the sheet straight away.
  if (isOpen && (!isMounted || isClosing)) {
    setIsMounted(true);
    setIsClosing(false);
  }
  // Closing: keep it on screen while it slides down.
  if (!isOpen && isMounted && !isClosing) {
    setIsClosing(true);
  }

  useEffect(() => {
    if (!isClosing) {
      return;
    }
    const timeout = window.setTimeout(() => {
      setIsMounted(false);
      setIsClosing(false);
    }, EXIT_MS);
    return () => window.clearTimeout(timeout);
  }, [isClosing]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const target =
      initialFocus.current?.current ?? panelRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    target?.focus({preventScroll: true});

    window.history.pushState({[SHEET_HISTORY_KEY]: true}, '');
    let closedByBackGesture = false;

    // Hide the app behind the sheet from keyboard and screen readers.
    const appRoot = document.getElementById(APP_CONTENT_ID);
    const wasInert = appRoot?.inert ?? false;
    if (appRoot) appRoot.inert = true;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      // Keep Tab inside the sheet while it is open.
      if (event.key === 'Tab' && panelRef.current) {
        const focusables = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    const handlePopState = () => {
      closedByBackGesture = true;
      onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
      if (appRoot) appRoot.inert = wasInert;
      // Closed from inside the app: drop the history entry we pushed.
      if (!closedByBackGesture && window.history.state?.[SHEET_HISTORY_KEY]) {
        window.history.back();
      }
    };
  }, [isOpen, onCloseRef, initialFocus]);

  // Render as soon as isOpen flips (not a render later) so focus can move in.
  if (!isOpen && !isMounted) {
    return null;
  }

  const layer = document.getElementById(SHEET_LAYER_ID) ?? document.body;

  return createPortal(
    // Fills the app frame (not the browser window), so the backdrop and
    // sheet never spill past the app's edges on wide screens.
    <div className="pointer-events-auto absolute inset-0 flex items-end">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
        className={`absolute inset-0 bg-black/40 ${isClosing ? 'animate-fade-out' : 'animate-fade-in'}`}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={`sheet-dome relative max-h-[92%] w-full overflow-y-auto overscroll-contain bg-white px-5 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-[30px] shadow-[0_-10px_34px_rgba(0,0,0,0.14)] ${
          isClosing ? 'animate-sheet-down' : 'animate-sheet-up'
        }`}
      >
        <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-border-subtle" />
        <div className="mt-3">{children}</div>
      </div>
    </div>,
    layer,
  );
}
