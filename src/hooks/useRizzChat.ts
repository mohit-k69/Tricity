import {useCallback, useRef, useState} from 'react';
import {sendChatMessage} from '../api/chat';
import {toHistory} from '../services/chatService';
import type {ChatMessage, ChatReply, ChatSendOptions, ChatTurn} from '../types/chat';
import {userMessage} from '../types/errors';
import {useLatestRef} from './useLatestRef';

export type {ChatMessage, ChatSendOptions};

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
  // Bumped by clear(): a reply that was on its way for the old conversation is dropped.
  const conversationRef = useRef(0);
  // Changes on every clear(), so the chat screen can start completely fresh.
  const [conversationKey, setConversationKey] = useState(0);

  /** Asks Rizz and adds the answer (or an error) to the chat; resolves with that message. */
  const ask = useCallback(
    async (
      question: string,
      history: ChatTurn[],
      options?: ChatSendOptions,
    ): Promise<ChatMessage> => {
      const conversation = conversationRef.current;
      isReplyingRef.current = true;
      setIsReplying(true);
      let answer: ChatMessage;
      try {
        const reply = await sendReply(question, history, options);
        answer = {
          id: nextMessageId(),
          role: 'assistant',
          text: reply.text,
          ...(reply.intro ? {intro: reply.intro, followUp: reply.followUp ?? ''} : {}),
          cars: reply.cars,
          citations: reply.citations,
          ...(reply.bookingAction ? {bookingAction: reply.bookingAction} : {}),
        };
      } catch (caught) {
        const text = userMessage(caught, "Couldn't reach Rizz AI. Please try again.");
        answer = {id: nextMessageId(), role: 'error', text, question};
      } finally {
        if (conversationRef.current === conversation) {
          isReplyingRef.current = false;
          setIsReplying(false);
        }
      }
      // The chat was cleared (sign-out) while waiting: never show this reply.
      if (conversationRef.current !== conversation) return answer;
      setMessages((current) => [...current, answer]);
      return answer;
    },
    [sendReply],
  );

  /**
   * Sends a question. Resolves with Rizz's answer (or the error shown in its
   * place) once it is in the chat, or null when nothing was sent (empty text,
   * or a reply is still on its way). Callers that don't need the answer can
   * ignore it.
   */
  const sendMessage = useCallback(
    (rawText: string, options?: ChatSendOptions): Promise<ChatMessage | null> => {
      const text = rawText.trim();
      if (!text || isReplyingRef.current) return Promise.resolve(null);
      // An unanswered error is replaced by the new question.
      const earlier = messagesRef.current.filter((message) => message.role !== 'error');
      setMessages([...earlier, {id: nextMessageId(), role: 'user', text}]);
      return ask(text, toHistory(earlier), options);
    },
    [ask, messagesRef],
  );

  /** Asks the failed question again, without repeating the user's bubble. */
  const retry = useCallback(
    (errorId: string, options?: ChatSendOptions): Promise<ChatMessage | null> => {
      if (isReplyingRef.current) return Promise.resolve(null);
      const failed = messagesRef.current.find(
        (message): message is Extract<ChatMessage, {role: 'error'}> =>
          message.id === errorId && message.role === 'error',
      );
      if (!failed) return Promise.resolve(null);
      const remaining = messagesRef.current.filter((message) => message.id !== errorId);
      setMessages(remaining);
      // History is everything before the question being retried.
      const lastQuestion = remaining.map((message) => message.role).lastIndexOf('user');
      return ask(
        failed.question,
        toHistory(remaining.slice(0, Math.max(0, lastQuestion))),
        options,
      );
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

  /**
   * Wipes the whole conversation (e.g. on sign-out), so the next person on
   * this device starts with an empty chat. A reply still on its way is dropped.
   */
  const clear = useCallback(() => {
    conversationRef.current += 1;
    isReplyingRef.current = false;
    setIsReplying(false);
    setMessages([]);
    setConversationKey((key) => key + 1);
  }, []);

  return {
    messages,
    isReplying,
    sendMessage,
    retry,
    recordBookingOutcome,
    clear,
    conversationKey,
  };
}
