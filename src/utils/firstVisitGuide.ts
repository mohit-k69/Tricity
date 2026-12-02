/**
 * Decides who sees the one-time "Try Rizz AI" guide. Only genuine first
 * visits qualify: anyone who has seen it, signed up, or used the app in an
 * earlier version (saved wishlist) counts as an existing user.
 */

export const RIZZ_GUIDE_SEEN_KEY = 'tricity-rizz-guide-seen-v1';

/** Storage keys that prove someone has used the app before. */
const RETURNING_USER_KEYS = [
  RIZZ_GUIDE_SEEN_KEY,
  'tricity-auth-session-v1',
  'tricity-auth-accounts-v1',
  'rizz-ai-wishlist-ids-v1',
] as const;

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;

export function isFirstVisit(storage: ReadableStorage | null): boolean {
  if (!storage) {
    // Storage blocked (e.g. strict private mode): show once for this session.
    return true;
  }
  try {
    return RETURNING_USER_KEYS.every((key) => storage.getItem(key) === null);
  } catch {
    return true;
  }
}

export function markGuideSeen(storage: WritableStorage | null): void {
  try {
    storage?.setItem(RIZZ_GUIDE_SEEN_KEY, new Date().toISOString());
  } catch {
    // Nothing to do: the guide just won't be remembered.
  }
}
