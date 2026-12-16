import {CalendarX2, Check, CheckCircle2, Copy} from 'lucide-react';
import {useState} from 'react';
import type {Booking} from '../../types/booking';
import {formatBookingDate} from '../../utils/bookingRules';
import {bookingReference} from '../../utils/chatBooking';

export type ConfirmationKind = 'booked' | 'rescheduled' | 'cancelled';

const TITLES: Record<ConfirmationKind, string> = {
  booked: 'Test drive confirmed',
  rescheduled: 'Test drive rescheduled',
  cancelled: 'Test drive cancelled',
};

const FOOTERS: Record<ConfirmationKind, string> = {
  booked: 'Our showroom will call you to fix a time. Quote your Booking ID to make changes.',
  rescheduled: 'Our showroom will call you to fix the new time.',
  cancelled: 'Nothing more to do. You can book again anytime.',
};

/**
 * A short booking receipt: what happened, the Booking ID to quote later, and
 * the key details. Used after booking in the sheet and inside the Rizz chat.
 */
export function BookingConfirmation({
  booking,
  carName,
  kind = 'booked',
  className = '',
}: {
  booking: Booking;
  carName: string;
  kind?: ConfirmationKind;
  className?: string;
}) {
  const reference = bookingReference(booking.booking_id);
  const details: [string, string][] = [
    ['Car', carName],
    ['Date', formatBookingDate(booking.preferred_date)],
    ['Showroom', `${booking.showroom_city}, Tricity AutoHub`],
    ['Name', booking.customer_name],
  ];

  return (
    <div
      role="status"
      className={`animate-fade-up overflow-hidden rounded-2xl border border-border-hairline bg-white ${className}`}
    >
      <div
        className={`flex items-center gap-2.5 px-3.5 py-2.5 ${kind === 'cancelled' ? 'bg-surface-pill' : 'bg-success/10'}`}
      >
        {kind === 'cancelled' ? (
          <CalendarX2
            className="h-5 w-5 shrink-0 text-ink-secondary"
            strokeWidth={2}
            aria-hidden="true"
          />
        ) : (
          <CheckCircle2
            className="h-5 w-5 shrink-0 text-success"
            strokeWidth={2}
            aria-hidden="true"
          />
        )}
        <p className="text-[14.5px] font-semibold tracking-[-0.01em] text-ink-primary">
          {TITLES[kind]}
        </p>
      </div>

      <div className="px-3.5 pt-2.5 pb-3">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-secondary">
          Booking ID
        </p>
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[17px] font-semibold tracking-[0.04em] text-ink-primary">
            {reference}
          </p>
          <CopyButton text={reference} />
        </div>

        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
          {details.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-ink-secondary">{label}</dt>
              <dd className="min-w-0 truncate text-right font-medium text-ink-primary">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <p className="border-t border-border-hairline px-3.5 py-2 text-[12px] leading-snug text-ink-secondary">
        {FOOTERS[kind]}
      </p>
    </div>
  );
}

/** Copies a Booking ID, then shows "Copied". Hidden where the clipboard isn't available. */
export function CopyButton({text}: {text: string}) {
  const [copied, setCopied] = useState(false);
  if (typeof navigator === 'undefined' || !navigator.clipboard) return null;
  return (
    <button
      type="button"
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => setCopied(true),
          () => setCopied(false),
        )
      }
      aria-label={copied ? 'Booking ID copied' : 'Copy Booking ID'}
      className="flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold text-brand transition-colors hover:bg-surface-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
      )}
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}
