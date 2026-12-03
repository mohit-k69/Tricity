import {useCallback, useEffect, useState} from 'react';
import {isFirstVisit, markGuideSeen} from '../utils/firstVisitGuide';

/** Delay before the guide appears, so the app is seen first. */
const GUIDE_DELAY_MS = 1500;

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * One-time guide pointing first-time visitors to Rizz AI. It appears only on
 * the Explore home with nothing else open, after a pause. Signing in or
 * opening Rizz AI first means it's no longer needed.
 */
export function useFirstVisitGuide({
  isOnRizzAi,
  isExploreHomeCalm,
  isSignedIn,
}: {
  isOnRizzAi: boolean;
  /** Explore home with no pushed screen or sheet on top. */
  isExploreHomeCalm: boolean;
  isSignedIn: boolean;
}) {
  const [isFirst] = useState(() => isFirstVisit(browserStorage()));
  const [isEligible, setIsEligible] = useState(isFirst);
  const [isVisible, setIsVisible] = useState(false);

  const finish = useCallback(() => {
    setIsEligible(false);
    setIsVisible(false);
  }, []);

  if (isEligible && (isSignedIn || isOnRizzAi)) {
    finish();
  }

  // Once it's over, remember it on this device so it never shows again.
  useEffect(() => {
    if (isFirst && !isEligible) markGuideSeen(browserStorage());
  }, [isFirst, isEligible]);

  useEffect(() => {
    if (!isEligible || !isExploreHomeCalm || isVisible) return;
    const timeout = window.setTimeout(() => {
      setIsVisible(true);
      // Remember straight away: it is shown once, even if they reload or leave.
      markGuideSeen(browserStorage());
    }, GUIDE_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [isEligible, isVisible, isExploreHomeCalm]);

  return {isVisible, finish};
}
