import type {ShowroomCity} from './booking.ts';
import type {Car} from './car.ts';
import {UserFacingError} from './errors.ts';

/** One past message sent to the Edge Function as context. */
/** How a question was asked: by voice, the reply is read aloud, so Rizz keeps it short. */
export interface ChatSendOptions {
  voice?: boolean;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** A policy document or listing the assistant's answer is based on. */
export interface ChatCitation {
  title: string;
  url?: string;
  snippet?: string;
}

/**
 * The parts of a reply the backend sent separately (`lead_text` / `intro`
 * and `follow_up` / `reply`), so the UI can put the cars between them.
 */
export interface ChatReplySections {
  /** One-line opener shown above the car cards. */
  intro?: string;
  /** Comparison and follow-up question shown below the car cards. */
  followUp?: string;
}

export const CHAT_BOOKING_ACTIONS = ['book', 'reschedule', 'cancel', 'view'] as const;
export type ChatBookingActionType = (typeof CHAT_BOOKING_ACTIONS)[number];

/**
 * What the customer asked Rizz to do with a test drive. The app shows a
 * secure panel for it under the reply (sign-in first for guests); every
 * change is made with the customer's own session, never by Rizz.
 */
export interface ChatBookingAction {
  type: ChatBookingActionType;
  /** The car to book (only for 'book'), as a live inventory row. */
  car?: Car;
  /** A date the customer mentioned (YYYY-MM-DD). */
  preferredDate?: string;
  showroomCity?: ShowroomCity;
  /** The customer's words for which booking ("the Creta", "Friday's"). */
  bookingHint?: string;
  /** A Booking ID the customer gave, e.g. "TD-1A2B3C4D". */
  bookingRef?: string;
}

/** A parsed reply from `functions/v1/chat`. */
export interface ChatReply extends ChatReplySections {
  /** The whole reply as one text (also what goes back as history). */
  text: string;
  citations: ChatCitation[];
  /** Recommended cars, refreshed from `public.cars` when possible. */
  cars: Car[];
  bookingAction?: ChatBookingAction;
}

/** A message in the Rizz AI conversation. */
export type ChatMessage =
  | {id: string; role: 'user'; text: string}
  | ({
      id: string;
      role: 'assistant';
      text: string;
      cars: Car[];
      citations: ChatCitation[];
      bookingAction?: ChatBookingAction;
      /**
       * What happened in the booking panel, e.g. "Booking confirmed: TD-1A2B3C4D,
       * Honda Amaze, Sat 19 Dec, Chandigarh". Sent back as history so Rizz
       * knows the Booking ID later.
       */
      bookingOutcome?: string;
    } & ChatReplySections)
  /** A failed reply: shown inline with a retry button, never sent as history. */
  | {id: string; role: 'error'; text: string; question: string};

export type ChatErrorKind =
  'network' | 'timeout' | 'rate-limit' | 'unauthorized' | 'server' | 'empty';

export class ChatError extends UserFacingError {
  readonly kind: ChatErrorKind;
  constructor(kind: ChatErrorKind, message: string) {
    super(message);
    this.name = 'ChatError';
    this.kind = kind;
  }
}
