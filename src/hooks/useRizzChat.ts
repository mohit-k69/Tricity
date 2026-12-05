import {useCallback, useRef, useState} from 'react';
import {sendChatMessage} from '../api/chat';
import {toHistory} from '../services/chatService';
import type {Car} from '../types/car';
import type {
  BookingIntent,
  BookingPanelStatus,
  BuyerProfile,
  ChatMessage,
  ChatReply,
  ChatSendOptions,
  ChatTurn,
  QuickReplySelection,
} from '../types/chat';
import {userMessage} from '../types/errors';
import {withBookingPanel} from '../utils/chatBooking';
import {useLatestRef} from './useLatestRef';

export type {ChatMessage};

let messageCounter = 0;
const nextMessageId = () => `msg-${Date.now()}-${(messageCounter += 1)}`;

type SendReply = (
  message: string,
  history: readonly ChatTurn[],
  options?: ChatSendOptions,
) => Promise<ChatReply>;

/**
 * Chat state for the Rizz AI tab. Kept in App so the conversation survives
 * switching tabs. Replies come from the Supabase Edge Function `chat`.
 */
export function useRizzChat(sendReply: SendReply = sendChatMessage) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isReplying, setIsReplying] = useState(false);
  // Read inside callbacks so a send never works from a stale conversation.
  const messagesRef = useLatestRef(messages);
  const isReplyingRef = useRef(false);
  // What Rizz has learned about the car the customer wants; sent back with each message.
  const buyerProfileRef = useRef<BuyerProfile | undefined>(undefined);

  const ask = useCallback(
    async (question: string, history: ChatTurn[], selection?: QuickReplySelection) => {
      isReplyingRef.current = true;
      setIsReplying(true);
      try {
        const reply = await sendReply(question, history, {
          ...(buyerProfileRef.current ? {buyerProfile: buyerProfileRef.current} : {}),
          ...(selection ? {selection} : {}),
        });
        if (reply.buyerProfile) buyerProfileRef.current = reply.buyerProfile;
        setMessages((current) => {
          const next: ChatMessage[] = reply.text
            ? [
                ...current,
                {
                  id: nextMessageId(),
                  role: 'assistant',
                  text: reply.text,
                  ...(reply.intro ? {intro: reply.intro, followUp: reply.followUp ?? ''} : {}),
                  cars: reply.cars,
                  citations: reply.citations,
                  ...(reply.quickReplies?.length ? {quickReplies: reply.quickReplies} : {}),
                },
              ]
            : current;
          return withPanelFor(next, reply.bookingIntent, reply.cars);
        });
      } catch (caught) {
        const text = userMessage(caught, "Couldn't reach Rizz AI. Please try again.");
        setMessages((current) => [
          ...current,
          {id: nextMessageId(), role: 'error', text, question, ...(selection ? {selection} : {})},
        ]);
      } finally {
        isReplyingRef.current = false;
        setIsReplying(false);
      }
    },
    [sendReply],
  );

  /**
   * Sends a typed message, or a tapped quick reply (its label as the message
   * plus the canonical selection). Either way it joins the conversation and
   * its history like any other message.
   */
  const sendMessage = useCallback(
    (rawText: string, selection?: QuickReplySelection) => {
      const text = rawText.trim();
      if (!text || isReplyingRef.current) return;
      // An unanswered error is replaced by the new question.
      const earlier = messagesRef.current.filter((message) => message.role !== 'error');
      setMessages([...earlier, {id: nextMessageId(), role: 'user', text}]);
      void ask(text, toHistory(earlier), selection);
    },
    [ask, messagesRef],
  );

  /** Asks the failed question again, without repeating the user's bubble. */
  const retry = useCallback(
    (errorId: string) => {
      if (isReplyingRef.current) return;
      const failed = messagesRef.current.find(
        (message): message is Extract<ChatMessage, {role: 'error'}> =>
          message.id === errorId && message.role === 'error',
      );
      if (!failed) return;
      const remaining = messagesRef.current.filter((message) => message.id !== errorId);
      setMessages(remaining);
      // History is everything before the question being retried.
      const lastQuestion = remaining.map((message) => message.role).lastIndexOf('user');
      void ask(
        failed.question,
        toHistory(remaining.slice(0, Math.max(0, lastQuestion))),
        failed.selection,
      );
    },
    [ask, messagesRef],
  );

  /** Opens the booking panel without asking Rizz (e.g. a guest taps Book Test Drive). */
  const startBookingFlow = useCallback((intent: BookingIntent, car?: Car) => {
    setMessages((current) => withPanelFor(current, intent, car ? [car] : []));
  }, []);

  /** Remembers which booking the customer picked in a panel. */
  const selectBookingInPanel = useCallback((panelId: string, bookingId: string | undefined) => {
    setMessages((current) =>
      current.map((message) =>
        message.id === panelId && message.role === 'booking'
          ? {...message, selectedBookingId: bookingId}
          : message,
      ),
    );
  }, []);

  /**
   * Closes a panel. With a note (e.g. "Done. Your Creta test drive is now
   * on …"), Rizz says it in the conversation, so it is also in the history.
   */
  const finishBookingPanel = useCallback(
    (panelId: string, note?: string, status: Exclude<BookingPanelStatus, 'open'> = 'done') => {
      setMessages((current) => [
        ...current.map((message) =>
          message.id === panelId && message.role === 'booking' ? {...message, status} : message,
        ),
        ...(note
          ? [{id: nextMessageId(), role: 'assistant' as const, text: note, cars: [], citations: []}]
          : []),
      ]);
    },
    [],
  );

  return {
    messages,
    isReplying,
    sendMessage,
    retry,
    startBookingFlow,
    selectBookingInPanel,
    finishBookingPanel,
  };
}

/** Adds a booking panel for the reply's intent ('book' needs its car among the cards). */
function withPanelFor(
  messages: ChatMessage[],
  intent: BookingIntent | undefined,
  cars: readonly Car[],
): ChatMessage[] {
  if (!intent) return messages;
  const car = intent.type === 'book' ? cars.find((item) => item.id === intent.carId) : undefined;
  if (intent.type === 'book' && !car) return messages;
  return withBookingPanel(messages, {id: nextMessageId(), intent, ...(car ? {car} : {})});
}
