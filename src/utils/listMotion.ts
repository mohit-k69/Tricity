/** Gap between neighbouring cards as a list fades in, top to bottom. */
export const CARD_STAGGER_MS = 45;
/** Longest wait for any card, so lower cards never feel slow. */
export const MAX_CARD_DELAY_MS = 300;

/** Animation delay (ms) for the card at `index` (0 = first) in a freshly shown list. */
export function cardEnterDelay(index: number): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(Math.floor(index) * CARD_STAGGER_MS, MAX_CARD_DELAY_MS);
}
