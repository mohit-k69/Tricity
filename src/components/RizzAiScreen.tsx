import {ArrowUp, Heart, Mic, Sparkles, Star} from 'lucide-react';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import type {ChatMessage} from '../hooks/useRizzChat';
import {useSpeechRecognition} from '../hooks/useSpeechRecognition';
import type {VehicleListing} from '../types/vehicle';

interface RizzAiScreenProps {
  messages: readonly ChatMessage[];
  isReplying: boolean;
  onSendMessage: (text: string) => void;
  savedWishlistIds: ReadonlySet<string>;
  onToggleWishlist: (vehicleId: string) => void;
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
  savedWishlistIds,
  onToggleWishlist,
  onShowMessage,
}: RizzAiScreenProps) {
  const hasMessages = messages.length > 0;
  const isFirstRenderRef = useRef(true);

  // Keep the newest message in view: jump on open, glide on new messages.
  useLayoutEffect(() => {
    if (!hasMessages && !isReplying) {
      return;
    }
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: isFirstRenderRef.current ? 'auto' : 'smooth',
    });
  }, [messages.length, isReplying, hasMessages]);

  useEffect(() => {
    isFirstRenderRef.current = false;
  }, []);

  return (
    <>
      {/* Top is intentionally left empty for now. */}
      <main
        aria-label="Rizz AI"
        className={`flex flex-1 flex-col bg-white px-4 pt-[calc(24px+env(safe-area-inset-top,0px))] pb-[calc(160px+env(safe-area-inset-bottom,0px))] ${
          hasMessages ? '' : 'justify-center'
        }`}
      >
        {hasMessages ? (
          <ol aria-label="Conversation" className="flex flex-col gap-5">
            {messages.map((message) => (
              <li key={message.id} className="animate-fade-up">
                {message.role === 'user' ? (
                  <UserBubble text={message.text} />
                ) : (
                  <AssistantMessage
                    text={message.text}
                    vehicles={message.vehicles ?? []}
                    savedWishlistIds={savedWishlistIds}
                    onToggleWishlist={onToggleWishlist}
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

      {/* Portalled so the fixed composer isn't affected by the tab slide transform. */}
      {createPortal(
        <Composer
          isReplying={isReplying}
          onSend={onSendMessage}
          onShowMessage={onShowMessage}
        />,
        document.body,
      )}
    </>
  );
}

function EmptyState({
  onPickSuggestion,
}: {
  onPickSuggestion: (text: string) => void;
}) {
  return (
    <div className="animate-fade-up flex flex-col items-center text-center">
      <div
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-pill text-brand-coral"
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
      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-coral/10 text-brand-coral"
    >
      <Sparkles className="h-[15px] w-[15px]" strokeWidth={2} />
    </span>
  );
}

function AssistantMessage({
  text,
  vehicles,
  savedWishlistIds,
  onToggleWishlist,
}: {
  text: string;
  vehicles: readonly VehicleListing[];
  savedWishlistIds: ReadonlySet<string>;
  onToggleWishlist: (vehicleId: string) => void;
}) {
  return (
    <div className="flex gap-2.5">
      <AssistantAvatar />
      <div className="min-w-0 flex-1">
        <p className="sr-only">Rizz AI:</p>
        <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink-primary">
          {text}
        </p>
        {vehicles.length > 0 ? (
          <ul className="mt-3 flex flex-col divide-y divide-border-hairline overflow-hidden rounded-2xl border border-border-hairline">
            {vehicles.map((vehicle) => (
              <ChatVehicleRow
                key={vehicle.id}
                vehicle={vehicle}
                isWishlisted={savedWishlistIds.has(vehicle.id)}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

function ChatVehicleRow({
  vehicle,
  isWishlisted,
  onToggleWishlist,
}: {
  vehicle: VehicleListing;
  isWishlisted: boolean;
  onToggleWishlist: (vehicleId: string) => void;
}) {
  return (
    <li className="flex items-center gap-3 bg-white py-2.5 pl-2.5 pr-1">
      <div aria-hidden="true" className="h-12 w-12 shrink-0 rounded-xl bg-[#efefef]" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[14px] font-semibold text-ink-primary">
            {vehicle.name}
          </p>
          <span
            aria-label={`Rated ${vehicle.rating} out of 5`}
            className="flex shrink-0 items-center gap-0.5 text-[12px] font-medium tabular-nums text-ink-primary"
          >
            <Star className="h-[10px] w-[10px] fill-ink-primary" aria-hidden="true" />
            {vehicle.rating}
          </span>
        </div>
        <p className="truncate text-[12px] text-ink-secondary">
          {vehicle.area}, {vehicle.city} · {vehicle.fuel} · {vehicle.transmission}
        </p>
        <p className="text-[13px] font-semibold tabular-nums text-ink-primary">
          {vehicle.priceAmount}
        </p>
      </div>
      <button
        type="button"
        aria-pressed={isWishlisted}
        aria-label={
          isWishlisted
            ? `Remove ${vehicle.name} from Wishlist`
            : `Save ${vehicle.name} to Wishlist`
        }
        onClick={() => onToggleWishlist(vehicle.id)}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-coral/45"
      >
        <Heart
          className={`h-[18px] w-[18px] ${
            isWishlisted ? 'fill-brand-coral text-brand-coral' : 'text-ink-primary'
          }`}
          strokeWidth={1.9}
          aria-hidden="true"
        />
      </button>
    </li>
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
    <div className="animate-fade-up fixed bottom-[calc(62px+env(safe-area-inset-bottom,0px))] left-1/2 z-30 w-full max-w-[430px] -translate-x-1/2 bg-gradient-to-t from-white from-70% to-white/0 px-3 pb-2.5 pt-4">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          handleSend();
        }}
        className="flex items-end gap-1.5 rounded-[26px] border border-border-subtle/85 bg-white py-1.5 pl-4 pr-1.5 shadow-airbnb-search transition-shadow duration-150 focus-within:border-[#c8c8c8] focus-within:shadow-airbnb-search-focus"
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
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-coral/40 ${
            isListening
              ? 'animate-mic-pulse bg-brand-coral text-white'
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
