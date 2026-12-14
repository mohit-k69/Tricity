/** Shared look of every text input: height, border, focus ring, disabled state. */
const FIELD_BASE =
  'border bg-white text-[16px] text-ink-primary outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-secondary/80 focus:border-ink-primary focus:shadow-[0_0_0_3px_rgb(34_34_34/0.08)] disabled:opacity-60';

/**
 * Classes for a text input. `layout` sets width and padding (full width by
 * default); the border turns red when the field is invalid.
 */
export function fieldClass(
  isInvalid: boolean,
  layout = 'w-full px-4',
  size: 'regular' | 'compact' = 'regular',
): string {
  // Compact fields (inside the chat) stay at 16px text so iPhones don't zoom in.
  const height = size === 'compact' ? 'h-10 rounded-xl' : 'h-[52px] rounded-2xl';
  return `${FIELD_BASE} ${height} ${layout} ${isInvalid ? 'border-danger' : 'border-border-subtle'}`;
}
