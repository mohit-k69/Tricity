import {useCallback, useEffect, useState} from 'react';
import type {ExploreDetail} from '../types/explore';

/** Marks the history entry we push when a screen opens inside Explore. */
const HISTORY_KEY = 'tricityExploreDetail';

const isDetailHistoryEntry = () => Boolean(window.history.state?.[HISTORY_KEY]);

/**
 * The screen pushed on top of Explore (a city's full list, or notifications).
 * Opening it adds a browser history entry, so the phone's back gesture or
 * button returns to Explore instead of leaving the app.
 */
export function useExploreDetail() {
  // Kept after closing so it stays drawn while sliding away.
  const [detail, setDetail] = useState<ExploreDetail | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const open = useCallback((next: ExploreDetail) => {
    setDetail(next);
    setIsOpen(true);
    window.history.pushState({[HISTORY_KEY]: true}, '');
  }, []);

  const close = useCallback(() => {
    if (isDetailHistoryEntry()) {
      window.history.back(); // the popstate listener below closes the screen
    } else {
      setIsOpen(false);
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      if (!isDetailHistoryEntry()) {
        setIsOpen(false);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  return {detail, isOpen, open, close};
}
