import {Trash2} from 'lucide-react';
import {useEffect, useRef} from 'react';
import {FormError} from '../ui/Form';
import {Spinner} from '../ui/Spinner';
import {PROFILE_ERROR_ID, PROFILE_TITLE_ID} from './profileShared';

/** "Delete your account?" step, with the safe choice focused. */
export function DeleteAccountConfirm({
  email,
  error,
  isBusy,
  isDeleting,
  onConfirm,
  onCancel,
}: {
  email: string;
  error: string | null;
  isBusy: boolean;
  isDeleting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  // The safe choice gets focus when the confirmation appears.
  useEffect(() => {
    cancelRef.current?.focus({preventScroll: true});
  }, []);

  return (
    <div className="animate-fade-up pt-4">
      <span
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-full bg-danger/10 text-danger"
      >
        <Trash2 className="h-[22px] w-[22px]" strokeWidth={2} />
      </span>
      <h2
        id={PROFILE_TITLE_ID}
        className="mt-4 text-[22px] font-semibold tracking-[-0.02em] text-ink-primary"
      >
        Delete your account?
      </h2>
      <p className="mt-1.5 text-[14px] leading-relaxed text-ink-secondary">
        This permanently deletes your account and your test-drive bookings for{' '}
        <span className="font-semibold text-ink-primary">{email}</span>. This can't be undone.
      </p>

      <FormError id={PROFILE_ERROR_ID} message={error} spacing="mt-2" />

      <button
        type="button"
        onClick={onConfirm}
        disabled={isBusy}
        className="mt-5 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-danger text-[15px] font-semibold text-white transition-all duration-150 hover:bg-danger/90 active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40 focus-visible:ring-offset-2"
      >
        {isDeleting ? <Spinner /> : null}
        Yes, delete my account
      </button>
      <button
        ref={cancelRef}
        type="button"
        onClick={onCancel}
        disabled={isBusy}
        className="mt-3 flex h-[52px] w-full items-center justify-center rounded-2xl border border-border-subtle bg-white text-[15px] font-semibold text-ink-primary transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
      >
        Cancel
      </button>
    </div>
  );
}
