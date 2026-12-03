import {Loader2} from 'lucide-react';

/** Spinning loader icon. Decorative unless given a `label`. */
export function Spinner({
  className = 'h-[18px] w-[18px]',
  label,
}: {
  className?: string;
  /** Screen-reader text when the spinner replaces a button's label. */
  label?: string;
}) {
  return label ? (
    <Loader2 className={`${className} animate-spin`} aria-label={label} />
  ) : (
    <Loader2 className={`${className} animate-spin`} aria-hidden="true" />
  );
}
