import {useCallback, useState, type UIEvent} from 'react';

/** Tracks whether a scroll container has moved off the top (for header hairlines). */
export function useScrolled(threshold = 4) {
  const [isScrolled, setIsScrolled] = useState(false);
  const onScroll = useCallback(
    (event: UIEvent<HTMLElement>) => {
      setIsScrolled(event.currentTarget.scrollTop > threshold);
    },
    [threshold],
  );
  return {isScrolled, onScroll, setIsScrolled};
}
