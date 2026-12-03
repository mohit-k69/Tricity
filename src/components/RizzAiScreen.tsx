import {ArrowUp, ExternalLink, FileText, Mic, RotateCw, Sparkles} from 'lucide-react';
import {useLayoutEffect, useRef, useState} from 'react';
import type {ChatMessage} from '../hooks/useRizzChat';
import {useSpeechRecognition} from '../hooks/useSpeechRecognition';
import type {Car} from '../types/car';
import type {ChatCitation} from '../types/chat';
import {parseReply, type TextSpan} from '../utils/chatText';
import {cardEnterDelay} from '../utils/listMotion';
import {VehicleCard} from './VehicleCard';

interface RizzAiScreenProps {
  messages: readonly ChatMessage[];
  isReplying: boolean;
  onSendMessage: (text: string) => void;
  /** Asks a failed question again (by the error message's id). */
  onRetry: (errorId: string) => void;
  /** Same handler as the Explore cards (gated by requireAuth). */
  onBookTestDrive: (car: Car) => void;
  onShowMessage: (text: string) => void;
}

const SUGGESTIONS = [
  'SUVs in Mohali',
  'Cars under ₹8 lakh',
  'Automatic sedans',
  'Electric cars',
] as const;

const MAX_INPUT_HEIGHT_PX = 120;

export function RizzAiScreen({
  messages,
  isReplying,
  onSendMessage,
  onRetry,
  onBookTestDrive,
  onShowMessage,
}: RizzAiScreenProps) {
  const hasMessages = messages.length > 0;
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
                    cars={message.cars}
                    citations={message.citations}
                    onBookTestDrive={onBookTestDrive}
                  />
                ) : (
                  <ErrorMessage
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
          <EmptyState onPickSuggestion={onSendMessage} />
        )}
      </main>

      <Composer isReplying={isReplying} onSend={onSendMessage} onShowMessage={onShowMessage} />
    </div>
  );
}

function EmptyState({onPickSuggestion}: {onPickSuggestion: (text: string) => void}) {
  return (
    <div className="animate-fade-up flex flex-col items-center text-center">
      <div
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-pill text-brand"
      >
        <Sparkles className="h-[22px] w-[22px]" strokeWidth={1.75} />
      </div>
      <h1 className="mt-4 text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-primary">
        How can I help you today?
      </h1>
      <p className="mt-1.5 max-w-[280px] text-[14px] leading-relaxed text-ink-secondary">
        Ask about cars across Chandigarh, Panchkula and Mohali.
      </p>

      <div className="mt-6 grid w-full grid-cols-2 gap-2.5">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onPickSuggestion(suggestion)}
            className="min-h-[48px] rounded-2xl border border-border-subtle bg-white px-3 py-2.5 text-left text-[13.5px] font-medium leading-snug text-ink-primary transition-all duration-150 hover:border-[#b0b0b0] hover:bg-[#fafafa] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
          >
            {suggestion}
          </button>
        ))}
      </div>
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

function AssistantAvatar() {
  return (
    <span
      aria-hidden="true"
      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand"
    >
      <Sparkles className="h-[15px] w-[15px]" strokeWidth={2} />
    </span>
  );
}

function Spans({spans}: {spans: readonly TextSpan[]}) {
  return (
    <>
      {spans.map((span, index) =>
        span.bold ? (
          <strong key={index} className="font-semibold">
            {span.text}
          </strong>
        ) : (
          <span key={index}>{span.text}</span>
        ),
      )}
    </>
  );
}

/** The reply text with light formatting (paragraphs, lists, bold). */
function ReplyText({text}: {text: string}) {
  return (
    <div className="flex flex-col gap-2.5 break-words text-[14.5px] leading-relaxed text-ink-primary">
      {parseReply(text).map((block, index) => {
        if (block.type === 'paragraph') {
          return (
            <p key={index} className="whitespace-pre-wrap">
              <Spans spans={block.spans} />
            </p>
          );
        }
        const List = block.ordered ? 'ol' : 'ul';
        return (
          <List
            key={index}
            className={`flex flex-col gap-1 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-ink-secondary`}
          >
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex} className="pl-0.5">
                <Spans spans={item} />
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}

function AssistantMessage({
  text,
  cars,
  citations,
  onBookTestDrive,
}: {
  text: string;
  cars: readonly Car[];
  citations: readonly ChatCitation[];
  onBookTestDrive: (car: Car) => void;
}) {
  return (
    <div className="flex gap-2.5">
      <AssistantAvatar />
      <div className="min-w-0 flex-1">
        <p className="sr-only">Rizz AI:</p>
        <ReplyText text={text} />

        {cars.length > 0 ? (
          // Same compact card as the Explore carousels; bleeds to the screen edge.
          <div
            role="region"
            aria-label="Recommended cars"
            className="carousel-touch no-scrollbar -mr-4 mt-3.5 flex flex-nowrap gap-3 overflow-x-auto overscroll-x-contain scroll-smooth snap-x snap-proximity pb-1 pr-4"
          >
            {cars.map((car, index) => (
              <VehicleCard
                key={car.id}
                car={car}
                onBookTestDrive={onBookTestDrive}
                className="animate-card-enter"
                style={{animationDelay: `${cardEnterDelay(index)}ms`}}
              />
            ))}
          </div>
        ) : null}

        {citations.length > 0 ? <Citations citations={citations} /> : null}
      </div>
    </div>
  );
}

/** Policy / listing sources the answer is based on. */
function Citations({citations}: {citations: readonly ChatCitation[]}) {
  return (
    <div className="mt-3">
      <p className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-ink-secondary">
        Sources
      </p>
      <ul aria-label="Sources" className="mt-1.5 flex flex-wrap gap-1.5">
        {citations.map((citation) => {
          const body = (
            <>
              <FileText
                className="h-[12px] w-[12px] shrink-0 text-brand"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <span className="truncate">{citation.title}</span>
              {citation.url ? (
                <ExternalLink
                  className="h-[11px] w-[11px] shrink-0 text-ink-secondary"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              ) : null}
            </>
          );
          const className =
            'flex max-w-full items-center gap-1.5 rounded-full bg-surface-pill px-2.5 py-1.5 text-[12px] font-medium leading-none text-ink-primary';
          return (
            <li key={`${citation.title}|${citation.url ?? ''}`} className="min-w-0 max-w-full">
              {citation.url ? (
                <a
                  href={citation.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={citation.snippet ?? citation.title}
                  className={`${className} transition-colors duration-150 hover:bg-[#e8e8e8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25`}
                >
                  {body}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : (
                <span className={className} title={citation.snippet ?? citation.title}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A failed reply, with a way to ask again. */
function ErrorMessage({
  text,
  isRetrying,
  onRetry,
}: {
  text: string;
  isRetrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="flex gap-2.5">
      <AssistantAvatar />
      <div role="alert" className="min-w-0 flex-1 rounded-2xl bg-[#c13515]/[0.05] px-3.5 py-3">
        <p className="text-[14px] leading-relaxed text-ink-primary">{text}</p>
        <button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          className="mt-2.5 flex min-h-[36px] items-center gap-1.5 rounded-full border border-border-subtle bg-white px-3.5 text-[13px] font-semibold text-ink-primary transition-all duration-150 hover:border-[#b0b0b0] active:scale-[0.97] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
        >
          <RotateCw className="h-[13px] w-[13px]" strokeWidth={2.2} aria-hidden="true" />
          Try again
        </button>
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-2.5" role="status" aria-label="Rizz AI is typing">
      <AssistantAvatar />
      <span className="flex items-center gap-1 rounded-full bg-surface-pill px-3 py-2.5">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            aria-hidden="true"
            className="animate-typing-dot h-1.5 w-1.5 rounded-full bg-ink-secondary"
            style={{animationDelay: `${delay}ms`}}
          />
        ))}
      </span>
    </div>
  );
}

function Composer({
  isReplying,
  onSend,
  onShowMessage,
}: {
  isReplying: boolean;
  onSend: (text: string) => void;
  onShowMessage: (text: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // Text typed before dictation started, so speech is appended rather than replacing it.
  const textBeforeDictationRef = useRef('');

  const {isSupported, isListening, start, stop} = useSpeechRecognition({
    onTranscript: (transcript) => {
      const prefix = textBeforeDictationRef.current;
      setDraft(prefix ? `${prefix} ${transcript}` : transcript);
    },
    onError: onShowMessage,
  });

  // Grow the textarea with its content, up to a few lines.
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) {
      return;
    }
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, MAX_INPUT_HEIGHT_PX)}px`;
  }, [draft]);

  const canSend = draft.trim().length > 0 && !isReplying;

  const handleSend = () => {
    if (!canSend) {
      return;
    }
    if (isListening) {
      stop();
    }
    onSend(draft);
    setDraft('');
  };

  const handleMicPress = () => {
    if (isListening) {
      stop();
      return;
    }
    if (!isSupported) {
      onShowMessage("Voice input isn't supported in this browser.");
      return;
    }
    textBeforeDictationRef.current = draft.trim();
    start();
  };

  return (
    <div className="shrink-0 bg-white px-3 pb-2.5 pt-1.5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          handleSend();
        }}
        className="flex items-end gap-1.5 rounded-[26px] border border-border-subtle/85 bg-white py-1.5 pl-4 pr-1.5 shadow-search transition-shadow duration-150 focus-within:border-[#c8c8c8] focus-within:shadow-search-focus"
      >
        <label htmlFor="rizz-ai-input" className="sr-only">
          Message Rizz AI
        </label>
        <textarea
          id="rizz-ai-input"
          ref={inputRef}
          rows={1}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              handleSend();
            }
          }}
          placeholder={isListening ? 'Listening…' : 'Ask Rizz AI anything'}
          className="max-h-[120px] min-h-[36px] min-w-0 flex-1 resize-none bg-transparent py-[7px] text-[16px] leading-[22px] text-ink-primary placeholder:text-ink-secondary focus:outline-none"
        />

        <button
          type="button"
          onClick={handleMicPress}
          aria-pressed={isListening}
          aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
            isListening
              ? 'animate-mic-pulse bg-brand text-white'
              : 'text-ink-primary hover:bg-surface-pill'
          }`}
        >
          <Mic className="h-[19px] w-[19px]" strokeWidth={2} aria-hidden="true" />
        </button>

        {draft.trim().length > 0 ? (
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message"
            className="animate-fade-in flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-primary text-white transition-all duration-150 hover:bg-ink-primary/90 active:scale-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/30"
          >
            <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.4} aria-hidden="true" />
          </button>
        ) : null}
      </form>
    </div>
  );
}
