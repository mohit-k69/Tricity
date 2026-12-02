import {useCallback, useEffect, useRef, useState} from 'react';

const TOAST_DURATION_MS = 2400;

/** Small transient message shown above the bottom navigation. */
export function useToast() {
  const [message, setMessage] = useState<{text: string; id: number} | null>(
    null,
  );
  const timeoutRef = useRef<number | undefined>(undefined);

  const showToast = useCallback((text: string) => {
    window.clearTimeout(timeoutRef.current);
    setMessage({text, id: Date.now()});
    timeoutRef.current = window.setTimeout(
      () => setMessage(null),
      TOAST_DURATION_MS,
    );
  }, []);

  useEffect(() => () => window.clearTimeout(timeoutRef.current), []);

  return {toast: message, showToast};
}

export function Toast({
  toast,
  raised = false,
}: {
  toast: {text: string; id: number} | null;
  /** Lift the toast above a bottom composer (Rizz AI chat input). */
  raised?: boolean;
}) {
  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed left-1/2 ${
        raised
          ? 'bottom-[calc(140px+env(safe-area-inset-bottom,0px))]'
          : 'bottom-[calc(76px+env(safe-area-inset-bottom,0px))]'
      } z-50 flex w-full max-w-[430px] -translate-x-1/2 justify-center px-4`}
    >
      {toast ? (
        <p
          key={toast.id}
          className="animate-fade-up rounded-full bg-ink-primary px-4 py-2.5 text-[13px] font-medium text-white shadow-[0_6px_20px_rgba(0,0,0,0.18)]"
        >
          {toast.text}
        </p>
      ) : null}
    </div>
  );
}
