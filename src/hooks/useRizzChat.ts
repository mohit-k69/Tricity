import {useCallback, useEffect, useRef, useState} from 'react';
import type {VehicleListing} from '../types/vehicle';
import {generateRizzReply} from '../utils/rizzReplies';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  vehicles?: VehicleListing[];
}

/** Short pause so replies feel considered rather than instant. */
const REPLY_DELAY_MS = 700;

let messageCounter = 0;
const nextMessageId = () => `msg-${Date.now()}-${(messageCounter += 1)}`;

/**
 * Chat state for the Rizz AI tab. Kept in App so the conversation survives
 * switching tabs. Replies come from the local responder for now.
 */
export function useRizzChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isReplying, setIsReplying] = useState(false);
  const replyTimeoutRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(replyTimeoutRef.current), []);

  const sendMessage = useCallback(
    (rawText: string) => {
      const text = rawText.trim();
      if (!text || isReplying) {
        return;
      }

      setMessages((current) => [
        ...current,
        {id: nextMessageId(), role: 'user', text},
      ]);
      setIsReplying(true);

      replyTimeoutRef.current = window.setTimeout(() => {
        const reply = generateRizzReply(text);
        setMessages((current) => [
          ...current,
          {
            id: nextMessageId(),
            role: 'assistant',
            text: reply.text,
            vehicles: reply.vehicles,
          },
        ]);
        setIsReplying(false);
      }, REPLY_DELAY_MS);
    },
    [isReplying],
  );

  return {messages, isReplying, sendMessage};
}
