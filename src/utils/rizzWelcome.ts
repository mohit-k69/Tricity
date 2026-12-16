/** Pure helpers for `RizzWelcome`, kept apart so Node's test runner can test them. */

export const DEFAULT_AGENT_NAME = 'Rizz';

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

/** Blank or whitespace-only names fall back to "Rizz". */
export function resolveAgentName(name: string | null | undefined): string {
  return name?.trim() || DEFAULT_AGENT_NAME;
}

/** Any number becomes a valid heading level (1-6); non-numbers become 1. */
export function clampHeadingLevel(level: number): HeadingLevel {
  if (!Number.isFinite(level)) return 1;
  return Math.min(6, Math.max(1, Math.round(level))) as HeadingLevel;
}

/**
 * React keys for a list of option ids. Repeated ids get their index appended,
 * so a duplicate never makes React reuse the wrong button.
 */
export function uniqueKeys(ids: readonly string[]): string[] {
  const used = new Set<string>();
  return ids.map((id, index) => {
    let key = id;
    if (used.has(key)) key = `${id}-${index}`;
    while (used.has(key)) key = `${key}-${index}`;
    used.add(key);
    return key;
  });
}
