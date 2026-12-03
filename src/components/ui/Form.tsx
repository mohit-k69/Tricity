import type {ReactNode} from 'react';

/** Bold label above a field. Pass `htmlFor` for inputs or `id` for a group's label. */
export function FieldLabel({
  htmlFor,
  id,
  className = '',
  children,
}: {
  htmlFor?: string;
  id?: string;
  /** Spacing, e.g. "mt-4". */
  className?: string;
  children: ReactNode;
}) {
  return (
    <label
      htmlFor={htmlFor}
      id={id}
      className={`block text-[13px] font-semibold text-ink-primary ${className}`}
    >
      {children}
    </label>
  );
}

/**
 * Red message under a form. Always rendered (hidden when empty) so screen
 * readers announce it as soon as it appears.
 */
export function FormError({
  id,
  message,
  spacing = 'mt-3',
}: {
  id: string;
  message: string | null;
  spacing?: string;
}) {
  return (
    <p
      id={id}
      role="alert"
      className={`text-[13px] font-medium text-danger ${message ? spacing : 'sr-only'}`}
    >
      {message ?? ''}
    </p>
  );
}
