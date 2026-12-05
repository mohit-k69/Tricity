import type {ShowroomCity} from './booking.ts';
import type {Car} from './car.ts';
import {UserFacingError} from './errors.ts';

/** One past message sent to the Edge Function as context. */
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

export type BookingIntentType = 'view' | 'book' | 'reschedule' | 'cancel';

/**
 * What the customer wants to do with their test drives, as Rizz understood
 * it (`booking_action` in the chat response). Only a hint for the in-chat
 * booking panel: the panel signs the customer in and every change goes
 * through their own session, never through the chat function.
 */
export interface BookingIntent {
  type: BookingIntentType;
  /** 'book': the car to book. */
  carId?: string;
  /** Words the customer used to point at a booking ("the Creta", "Friday's"). */
  bookingHint?: string;
  /** A new date the customer asked for (YYYY-MM-DD). */
  preferredDate?: string;
  showroomCity?: ShowroomCity;
}

/**
 * A tappable answer to Rizz's discovery question (`quick_replies`). Tapping
 * sends `label` as the customer's message and `{slot, value}` as the
 * selection, so the backend records the canonical value.
 */
export interface QuickReply {
  label: string;
  slot: string;
  value: string;
}

export type QuickReplySelection = Pick<QuickReply, 'slot' | 'value'>;

/**
 * What Rizz has learned about the car the customer wants (`buyer_profile`).
 * Owned by the chat function: the app only keeps the latest copy and sends
 * it back with the next message.
 */
export type BuyerProfile = Record<string, unknown>;

/** A parsed reply from `functions/v1/chat`. */
export interface ChatReply extends ChatReplySections {
  /** The whole reply as one text (also what goes back as history). */
  text: string;
  citations: ChatCitation[];
  /** Recommended cars, refreshed from `public.cars` when possible. */
  cars: Car[];
  bookingIntent?: BookingIntent;
  /** Answer buttons for the question the reply asks (none when it asks none). */
  quickReplies?: QuickReply[];
  buyerProfile?: BuyerProfile;
}

/** Extra context sent with a message. */
export interface ChatSendOptions {
  /** The latest buyer_profile Rizz returned. */
  buyerProfile?: BuyerProfile;
  /** Set when the message is a tapped quick reply. */
  selection?: QuickReplySelection;
}

/** Where an in-chat booking panel is. Only the newest open panel is shown. */
export type BookingPanelStatus = 'open' | 'done' | 'closed';

/** A message in the Rizz AI conversation. */
export type ChatMessage =
  | {id: string; role: 'user'; text: string}
  | ({
      id: string;
      role: 'assistant';
      text: string;
      cars: Car[];
      citations: ChatCitation[];
      /** Shown as buttons while this is the newest message. */
      quickReplies?: QuickReply[];
    } & ChatReplySections)
  /** A failed reply: shown inline with a retry button, never sent as history. */
  | {
      id: string;
      role: 'error';
      text: string;
      question: string;
      /** The quick reply that was tapped, so a retry sends it again. */
      selection?: QuickReplySelection;
    }
  /**
   * The in-chat booking panel (sign-in, pick a booking, date, confirm).
   * Holds no personal details or passwords; only a short note about it goes
   * back as history.
   */
  | {
      id: string;
      role: 'booking';
      intent: BookingIntent;
      /** 'book': the car, from the reply's cards. */
      car?: Car;
      /** The booking the customer picked (carried into a follow-up panel). */
      selectedBookingId?: string;
      status: BookingPanelStatus;
    };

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
