import {Check} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {VEHICLE_SORT_OPTIONS, type VehicleSortOption} from '../utils/sortVehicles';

interface SortSheetProps {
  isOpen: boolean;
  value: VehicleSortOption;
  onSelect: (value: VehicleSortOption) => void;
  onClose: () => void;
}

const EXIT_MS = 200;
const SHEET_HISTORY_KEY = 'tricitySortSheet';

/**
 * Bottom sheet with the sort options. Closes on backdrop tap, Escape,
 * the phone's back gesture, or picking an option.
 */
export function SortSheet({isOpen, value, onSelect, onClose}: SortSheetProps) {
  // Stay mounted briefly after closing so the sheet can slide back down.
  const [isMounted, setIsMounted] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (isOpen) {
      setIsMounted(true);
      setIsClosing(false);
      return;
    }
    if (!isMounted) {
      return;
    }
    setIsClosing(true);
    const timeout = window.setTimeout(() => {
      setIsMounted(false);
      setIsClosing(false);
    }, EXIT_MS);
    return () => window.clearTimeout(timeout);
  }, [isOpen, isMounted]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    selectedRef.current?.focus({preventScroll: true});

    // Own history entry, so the phone's back gesture closes just the sheet
    // and not the screen underneath it.
    window.history.pushState({[SHEET_HISTORY_KEY]: true}, '');
    let closedByBackGesture = false;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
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
      // Closed from inside the app: drop the entry we pushed.
      if (!closedByBackGesture && window.history.state?.[SHEET_HISTORY_KEY]) {
        window.history.back();
      }
    };
  }, [isOpen]);

  if (!isMounted) {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <button
        type="button"
        aria-label="Close sort options"
        tabIndex={-1}
        onClick={onClose}
        className={`absolute inset-0 bg-black/40 ${isClosing ? 'animate-fade-out' : 'animate-fade-in'}`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sort-sheet-title"
        className={`relative w-full max-w-[430px] rounded-t-[28px] bg-white px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-2.5 shadow-[0_-8px_30px_rgba(0,0,0,0.12)] ${
          isClosing ? 'animate-sheet-down' : 'animate-sheet-up'
        }`}
      >
        <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-border-subtle" />
        <h2
          id="sort-sheet-title"
          className="mb-1 mt-4 px-1 text-[18px] font-semibold tracking-[-0.015em] text-ink-primary"
        >
          Sort by
        </h2>
        <div role="radiogroup" aria-labelledby="sort-sheet-title" className="flex flex-col">
          {VEHICLE_SORT_OPTIONS.map((option) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                ref={isSelected ? selectedRef : undefined}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onSelect(option.value)}
                className={`flex min-h-[52px] items-center justify-between rounded-xl px-1 text-left text-[15px] transition-colors duration-150 hover:bg-surface-pill/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink-primary/25 ${
                  isSelected ? 'font-semibold text-ink-primary' : 'font-normal text-ink-primary'
                }`}
              >
                {option.label}
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 items-center justify-center rounded-full border transition-colors duration-150 ${
                    isSelected ? 'border-brand bg-brand text-white' : 'border-border-subtle'
                  }`}
                >
                  {isSelected ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
