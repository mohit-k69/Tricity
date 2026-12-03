import {ArrowUp, Mic} from 'lucide-react';
import {useLayoutEffect, useRef, useState} from 'react';
import {useSpeechRecognition} from '../../hooks/useSpeechRecognition';

const MAX_INPUT_HEIGHT_PX = 120;

/** Message box at the bottom of the chat, with voice input and a send button. */
export function ChatComposer({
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
        className="flex items-end gap-1.5 rounded-[26px] border border-border-subtle/85 bg-white py-1.5 pl-4 pr-1.5 shadow-search transition-shadow duration-150 focus-within:border-border-emphasis focus-within:shadow-search-focus"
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
