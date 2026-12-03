import {Check} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';

const TOAST_DURATION_MS = 2400;

export interface ToastMessage {
  text: string;
  id: number;
  /** 'success' adds a green tick before the text. */
  tone?: 'success';
}

/** Small transient message shown at the bottom of the screen area. */
export function useToast() {
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const timeoutRef = useRef<number | undefined>(undefined);

  const showToast = useCallback((text: string, tone?: 'success') => {
    window.clearTimeout(timeoutRef.current);
    setMessage({text, id: Date.now(), tone});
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
  toast: ToastMessage | null;
  /** Lift the toast above a bottom composer (Rizz AI chat input). */
  raised?: boolean;
}) {
  return (
    <div
      aria-live="polite"
      className={`pointer-events-none absolute inset-x-0 z-50 flex justify-center px-4 transition-[bottom] duration-200 ${
        raised ? 'bottom-[76px]' : 'bottom-3'
      }`}
    >
      {toast ? (
        <p
          key={toast.id}
          className="animate-fade-up flex items-center gap-2 rounded-full bg-ink-primary px-4 py-2.5 text-[13px] font-medium text-white shadow-[0_6px_20px_rgba(0,0,0,0.18)]"
        >
          {toast.tone === 'success' ? (
            <span
              aria-hidden="true"
              className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#22a35a]"
            >
              <Check className="h-3 w-3 text-white" strokeWidth={3.2} />
            </span>
          ) : null}
          {toast.text}
        </p>
      ) : null}
    </div>
  );
}
