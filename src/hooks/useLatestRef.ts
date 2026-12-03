import {useLayoutEffect, useRef} from 'react';

/**
 * A ref that always holds the latest `value`. Lets long-lived listeners
 * (keyboard, back button, speech) call the newest callback without being
 * torn down and set up again on every render.
 */
export function useLatestRef<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
