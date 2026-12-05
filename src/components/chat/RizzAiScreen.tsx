import {useLayoutEffect, useRef} from 'react';
import type {ChatMessage} from '../../hooks/useRizzChat';
import type {Car} from '../../types/car';
import type {QuickReplySelection} from '../../types/chat';
import {activeBookingPanelId} from '../../utils/chatBooking';
import {AssistantMessage} from './AssistantMessage';
import {ChatBookingPanel} from './ChatBookingPanel';
import {ChatComposer} from './ChatComposer';
import {ChatEmptyState} from './ChatEmptyState';
import {ChatErrorMessage} from './ChatErrorMessage';
import {QuickReplies} from './QuickReplies';
import {TypingIndicator} from './TypingIndicator';

interface RizzAiScreenProps {
  messages: readonly ChatMessage[];
  isReplying: boolean;
  /** A typed message, or a tapped quick reply with its selection. */
  onSendMessage: (text: string, selection?: QuickReplySelection) => void;
  /** Asks a failed question again (by the error message's id). */
  onRetry: (errorId: string) => void;
  /** Car cards' Book Test Drive (guests are signed in inside the chat first). */
  onBookTestDrive: (car: Car) => void;
  /** Opens the booking sheet for a signed-in customer. */
  onOpenBookingSheet: (car: Car) => void;
  onSelectBooking: (panelId: string, bookingId: string | undefined) => void;
  onFinishBookingPanel: (panelId: string, note?: string, status?: 'done' | 'closed') => void;
  onShowMessage: (text: string) => void;
}

export function RizzAiScreen({
  messages,
  isReplying,
  onSendMessage,
  onRetry,
  onBookTestDrive,
  onOpenBookingSheet,
  onSelectBooking,
  onFinishBookingPanel,
  onShowMessage,
}: RizzAiScreenProps) {
  const hasMessages = messages.length > 0;
  const activePanelId = activeBookingPanelId(messages);
  // Closed and finished panels leave nothing behind (their outcome is a Rizz message).
  const shown = messages.filter(
    (message) => message.role !== 'booking' || message.id === activePanelId,
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  // Answer buttons belong to the newest reply only, and go once anything follows it.
  const newest = shown.at(-1);
  const quickReplies =
    !isReplying && newest?.role === 'assistant' ? (newest.quickReplies ?? []) : [];

  // Keep the newest message in view as the conversation grows.
  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || (!hasMessages && !isReplying)) {
      return;
    }
    scroller.scrollTo({top: scroller.scrollHeight, behavior: 'smooth'});
  }, [shown.length, isReplying, hasMessages]);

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
            {shown.map((message) => (
              <li key={message.id} className="animate-fade-up">
                {message.role === 'booking' ? (
                  <ChatBookingPanel
                    panel={message}
                    onSelectBooking={(bookingId) => onSelectBooking(message.id, bookingId)}
                    onFinish={(note, status) => onFinishBookingPanel(message.id, note, status)}
                    onBookCar={onOpenBookingSheet}
                  />
                ) : message.role === 'user' ? (
                  <UserBubble text={message.text} />
                ) : message.role === 'assistant' ? (
                  <>
                    <AssistantMessage
                      text={message.text}
                      intro={message.intro}
                      followUp={message.followUp}
                      cars={message.cars}
                      citations={message.citations}
                      onBookTestDrive={onBookTestDrive}
                    />
                    {message.id === newest?.id && quickReplies.length > 0 ? (
                      <QuickReplies replies={quickReplies} onPick={onSendMessage} />
                    ) : null}
                  </>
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

      <ChatComposer isReplying={isReplying} onSend={onSendMessage} onShowMessage={onShowMessage} />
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
