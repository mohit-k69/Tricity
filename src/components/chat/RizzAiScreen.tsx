import {useLayoutEffect, useRef, useState} from 'react';
import type {ChatMessage, ChatSendOptions} from '../../hooks/useRizzChat';
import type {Car} from '../../types/car';
import {AssistantMessage} from './AssistantMessage';
import {ChatComposer} from './ChatComposer';
import {ChatEmptyState} from './ChatEmptyState';
import {ChatErrorMessage} from './ChatErrorMessage';
import {TypingIndicator} from './TypingIndicator';
import {VoiceMode} from './VoiceMode';

interface RizzAiScreenProps {
  messages: readonly ChatMessage[];
  isReplying: boolean;
  /** Sends a question; resolves with Rizz's answer (null if nothing was sent). */
  onSendMessage: (text: string, options?: ChatSendOptions) => Promise<ChatMessage | null>;
  /** Asks a failed question again (by the error message's id). */
  onRetry: (errorId: string, options?: ChatSendOptions) => Promise<ChatMessage | null>;
  /** Same handler as the Explore cards (gated by requireAuth). */
  onBookTestDrive: (car: Car) => void;
  onShowMessage: (text: string, tone?: 'success') => void;
  /** Remembers what happened in a reply's booking panel (e.g. its Booking ID). */
  onBookingOutcome: (messageId: string, outcome: string) => void;
}

export function RizzAiScreen({
  messages,
  isReplying,
  onSendMessage,
  onRetry,
  onBookTestDrive,
  onShowMessage,
  onBookingOutcome,
}: RizzAiScreenProps) {
  const hasMessages = messages.length > 0;
  const [isVoiceOpen, setVoiceOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view as the conversation grows.
  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || (!hasMessages && !isReplying)) {
      return;
    }
    scroller.scrollTo({top: scroller.scrollHeight, behavior: 'smooth'});
  }, [messages.length, isReplying, hasMessages]);

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Top is intentionally left empty for now. */}
      <main
        ref={scrollRef}
        aria-label="Rizz AI"
        className={`flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain px-4 pb-4 pt-[calc(24px+env(safe-area-inset-top,0px))] ${
          hasMessages ? '' : 'justify-center'
        }`}
      >
        {hasMessages ? (
          <ol aria-label="Conversation" className="flex flex-col gap-5">
            {messages.map((message) => (
              <li key={message.id} className="animate-fade-up">
                {message.role === 'user' ? (
                  <UserBubble text={message.text} />
                ) : message.role === 'assistant' ? (
                  <AssistantMessage
                    text={message.text}
                    intro={message.intro}
                    followUp={message.followUp}
                    cars={message.cars}
                    citations={message.citations}
                    bookingAction={message.bookingAction}
                    messageId={message.id}
                    onBookTestDrive={onBookTestDrive}
                    onShowMessage={onShowMessage}
                    onAsk={onSendMessage}
                    onBookingOutcome={(outcome) => onBookingOutcome(message.id, outcome)}
                  />
                ) : (
                  <ChatErrorMessage
                    text={message.text}
                    isRetrying={isReplying}
                    onRetry={() => onRetry(message.id)}
                  />
                )}
              </li>
            ))}
            {isReplying ? (
              <li className="animate-fade-in">
                <TypingIndicator />
              </li>
            ) : null}
          </ol>
        ) : (
          <ChatEmptyState onPickSuggestion={onSendMessage} />
        )}
      </main>

      <ChatComposer
        isReplying={isReplying}
        onSend={onSendMessage}
        onOpenVoice={() => setVoiceOpen(true)}
        onShowMessage={onShowMessage}
      />

      {isVoiceOpen ? (
        <VoiceMode
          isReplying={isReplying}
          onSend={onSendMessage}
          onRetry={onRetry}
          onBookTestDrive={onBookTestDrive}
          onClose={() => setVoiceOpen(false)}
        />
      ) : null}
    </div>
  );
}

function UserBubble({text}: {text: string}) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[82%] whitespace-pre-wrap break-words rounded-[22px] rounded-br-md bg-surface-pill px-4 py-2.5 text-[14.5px] leading-relaxed text-ink-primary">
        {text}
      </p>
    </div>
  );
}
