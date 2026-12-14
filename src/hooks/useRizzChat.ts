import {useCallback, useRef, useState} from 'react';
import {sendChatMessage} from '../api/chat';
import {toHistory} from '../services/chatService';
import type {ChatMessage, ChatReply, ChatTurn} from '../types/chat';
import {userMessage} from '../types/errors';
import {useLatestRef} from './useLatestRef';

export type {ChatMessage};

let messageCounter = 0;
const nextMessageId = () => `msg-${Date.now()}-${(messageCounter += 1)}`;

type SendReply = (message: string, history: readonly ChatTurn[]) => Promise<ChatReply>;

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

  const ask = useCallback(
    async (question: string, history: ChatTurn[]) => {
      isReplyingRef.current = true;
      setIsReplying(true);
      try {
        const reply = await sendReply(question, history);
        setMessages((current) => [
          ...current,
          {
            id: nextMessageId(),
            role: 'assistant',
            text: reply.text,
            ...(reply.intro ? {intro: reply.intro, followUp: reply.followUp ?? ''} : {}),
            cars: reply.cars,
            citations: reply.citations,
            ...(reply.bookingAction ? {bookingAction: reply.bookingAction} : {}),
          },
        ]);
      } catch (caught) {
        const text = userMessage(caught, "Couldn't reach Rizz AI. Please try again.");
        setMessages((current) => [
          ...current,
          {id: nextMessageId(), role: 'error', text, question},
        ]);
      } finally {
        isReplyingRef.current = false;
        setIsReplying(false);
      }
    },
    [sendReply],
  );

  const sendMessage = useCallback(
    (rawText: string) => {
      const text = rawText.trim();
      if (!text || isReplyingRef.current) return;
      // An unanswered error is replaced by the new question.
      const earlier = messagesRef.current.filter((message) => message.role !== 'error');
      setMessages([...earlier, {id: nextMessageId(), role: 'user', text}]);
      void ask(text, toHistory(earlier));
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
      void ask(failed.question, toHistory(remaining.slice(0, Math.max(0, lastQuestion))));
    },
    [ask, messagesRef],
  );

  /**
   * Remembers what happened in a reply's booking panel (e.g. the new Booking
   * ID), so it goes back to Rizz as history on the next question.
   */
  const recordBookingOutcome = useCallback((messageId: string, outcome: string) => {
    setMessages((current) =>
      current.map((message) =>
        message.id === messageId && message.role === 'assistant'
          ? {...message, bookingOutcome: outcome}
          : message,
      ),
    );
  }, []);

  return {messages, isReplying, sendMessage, retry, recordBookingOutcome};
}
