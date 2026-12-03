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

/** A parsed reply from `functions/v1/chat`. */
export interface ChatReply extends ChatReplySections {
  /** The whole reply as one text (also what goes back as history). */
  text: string;
  citations: ChatCitation[];
  /** Recommended cars, refreshed from `public.cars` when possible. */
  cars: Car[];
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
