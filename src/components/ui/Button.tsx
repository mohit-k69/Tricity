import {ArrowLeft, RotateCw} from 'lucide-react';
import type {ReactNode, Ref} from 'react';
import {Spinner} from './Spinner';

/** The main call to action: full-width brown button, with a spinner while busy. */
export function PrimaryButton({
  children,
  isBusy = false,
  disabled = false,
  type = 'submit',
  onClick,
  className = '',
  size = 'regular',
}: {
  children: ReactNode;
  isBusy?: boolean;
  disabled?: boolean;
  type?: 'submit' | 'button';
  onClick?: () => void;
  /** Spacing from the content above, e.g. "mt-4". */
  className?: string;
  /** 'compact' is shorter, for forms inside the chat. */
  size?: 'regular' | 'compact';
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || isBusy}
      className={`flex ${size === 'compact' ? 'h-10 rounded-xl text-[14px]' : 'h-[52px] rounded-2xl text-[15px]'} w-full items-center justify-center gap-2 bg-brand font-semibold text-white transition-all duration-150 hover:bg-brand/90 active:scale-[0.99] disabled:bg-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 ${className}`}
    >
      {isBusy ? <Spinner /> : null}
      {children}
    </button>
  );
}

const RETRY_SIZES = {
  md: {
    button: 'min-h-[40px] px-4 text-[13.5px] disabled:opacity-60',
    icon: 'h-[14px] w-[14px]',
  },
  sm: {
    button: 'min-h-[36px] px-3.5 text-[13px] disabled:opacity-50',
    icon: 'h-[13px] w-[13px]',
  },
} as const;

/** Outlined "Try again" pill shown with error messages. */
export function RetryButton({
  onRetry,
  isRetrying,
  size = 'md',
  className = '',
}: {
  onRetry: () => void;
  /** Disables the button; the `md` size also spins its icon. */
  isRetrying: boolean;
  size?: keyof typeof RETRY_SIZES;
  className?: string;
}) {
  const styles = RETRY_SIZES[size];
  const spin = size === 'md' && isRetrying ? 'animate-spin' : '';
  return (
    <button
      type="button"
      onClick={onRetry}
      disabled={isRetrying}
      className={`flex items-center gap-1.5 rounded-full border border-border-subtle bg-white font-semibold text-ink-primary transition-all duration-150 hover:border-border-hover active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25 ${styles.button} ${className}`}
    >
      <RotateCw className={`${styles.icon} ${spin}`} strokeWidth={2.2} aria-hidden="true" />
      Try again
    </button>
  );
}

/** Small "← Label" link back to the previous step inside a sheet. */
export function BackLink({
  children,
  onClick,
  disabled,
  ref,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="-ml-2 flex min-h-[44px] items-center gap-1.5 rounded-full px-2 text-[13.5px] font-medium text-ink-secondary transition-colors hover:text-ink-primary disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
    >
      <ArrowLeft className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
      {children}
    </button>
  );
}
