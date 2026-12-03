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

/** A parsed reply from `functions/v1/chat`. */
export interface ChatReply {
  text: string;
  citations: ChatCitation[];
  /** Recommended cars, refreshed from `public.cars` when possible. */
  cars: Car[];
}

/** A message in the Rizz AI conversation. */
export type ChatMessage =
  | {id: string; role: 'user'; text: string}
  | {id: string; role: 'assistant'; text: string; cars: Car[]; citations: ChatCitation[]}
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
