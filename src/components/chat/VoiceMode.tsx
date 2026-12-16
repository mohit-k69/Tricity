import {Keyboard, Mic, Square, Volume2, VolumeX, X} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {createPortal} from 'react-dom';
import {useAudioLevel} from '../../hooks/useAudioLevel';
import {useLatestRef} from '../../hooks/useLatestRef';
import {useSpeechRecognition} from '../../hooks/useSpeechRecognition';
import {useSpeechSynthesis} from '../../hooks/useSpeechSynthesis';
import type {ChatMessage} from '../../hooks/useRizzChat';
import {speakableText, splitWords, wordIndexAt, type SpokenWord} from '../../utils/voiceText';
import {APP_CONTENT_ID, SHEET_LAYER_ID} from '../layout/MobileContainer';
import {Spinner} from '../ui/Spinner';

/** Where the conversation is: the orb's colours and motion follow it. */
type Phase = 'idle' | 'listening' | 'thinking' | 'speaking';

interface VoiceReply {
  text: string;
  words: SpokenWord[];
  /** "See 3 cars in chat": what the reply added that only the chat can show. */
  extra: string | null;
  /** Set for a failed reply, so it can be asked again. */
  errorId?: string;
}

const STATUS: Record<Phase, string> = {
  idle: 'Tap the orb to talk',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Tap to interrupt',
};

/**
 * Talk to Rizz: a full-screen scene with a living orb. It listens, sends what
 * was said through the normal chat (so the conversation, cars and booking
 * panels all land in the chat too), shows and speaks the reply with each word
 * lighting up, then listens again, hands-free.
 *
 * Speech is turned into text by the browser; replies are spoken with the
 * browser's own voices. The mic level only drives the animation.
 */
export function VoiceMode({
  isReplying,
  onSend,
  onRetry,
  onClose,
}: {
  isReplying: boolean;
  /** The chat's own send: resolves with Rizz's answer, or null if nothing was sent. */
  onSend: (text: string) => Promise<ChatMessage | null>;
  onRetry: (errorId: string) => Promise<ChatMessage | null>;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState<VoiceReply | null>(null);
  const [spokenIndex, setSpokenIndex] = useState(-1);
  const [hint, setHint] = useState<string | null>(null);
  const [speakReplies, setSpeakReplies] = useState(true);

  const sceneRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  // False once the scene closes, so a late answer is neither shown nor spoken.
  const openRef = useRef(true);
  // Mic metering is dropped for good if it ever clashes with recognition.
  const meterAllowedRef = useRef(true);
  const retryWithoutMeterRef = useRef(false);
  // Set to 1 on each spoken word; the orb loop lets it fade.
  const pulseRef = useRef(0);

  const isReplyingRef = useLatestRef(isReplying);
  const speakRepliesRef = useLatestRef(speakReplies);

  const {levelRef, start: startMeter, stop: stopMeter} = useAudioLevel();
  const {isSupported: canSpeak, speak, cancel: cancelSpeech, unlock} = useSpeechSynthesis();

  // `listen` and `recognition` need each other, so the callbacks go through refs.
  const listenRef = useRef<() => void>(() => {});
  const heardRef = useRef<(text: string) => void>(() => {});

  const {start: startListening, stop: stopListening} = useSpeechRecognition({
    onTranscript: setHeard,
    onError: (message, code) => {
      if (code === 'audio-capture' && meterAllowedRef.current) {
        // Some browsers can't share the mic between the meter and recognition.
        meterAllowedRef.current = false;
        retryWithoutMeterRef.current = true;
        stopMeter();
        return;
      }
      setHint(code === 'no-speech' ? "I didn't catch that. Tap the orb and try again." : message);
    },
    onEnd: (text) => heardRef.current(text),
  });

  const listen = useCallback(() => {
    cancelSpeech();
    setHint(null);
    setHeard('');
    if (isReplyingRef.current) {
      setPhase('idle');
      setHint('One moment, Rizz is still answering.');
      return;
    }
    setPhase('listening');
    startListening();
    if (meterAllowedRef.current) void startMeter();
  }, [cancelSpeech, startListening, startMeter, isReplyingRef]);

  /** Shows the reply, speaks it if wanted, then listens again (or waits). */
  const present = useCallback(
    (next: VoiceReply, listenAfter: boolean) => {
      if (!openRef.current) return;
      setReply(next);
      const done = () => {
        setSpokenIndex(next.words.length);
        if (listenAfter) listenRef.current();
        else setPhase('idle');
      };
      if (!speakRepliesRef.current || !canSpeak) {
        done();
        return;
      }
      setSpokenIndex(-1);
      setPhase('speaking');
      speak(next.text, {
        onBoundary: (charIndex) => {
          pulseRef.current = 1;
          setSpokenIndex(wordIndexAt(next.words, charIndex));
        },
        onEnd: done,
      });
    },
    [canSpeak, speak, speakRepliesRef],
  );

  /** Waits for Rizz's answer from the chat, then presents it. */
  const awaitAnswer = useCallback(
    async (pending: Promise<ChatMessage | null>) => {
      const answer = await pending;
      if (!openRef.current) return;
      if (!answer || answer.role === 'user') {
        setPhase('idle');
        setHint('One moment, Rizz is still answering.');
        return;
      }
      if (answer.role === 'error') {
        present(
          {text: answer.text, words: splitWords(answer.text), extra: null, errorId: answer.id},
          false,
        );
        return;
      }
      const text = speakableText(answer.text) || 'Here you go.';
      const extra =
        answer.cars.length > 0
          ? `See ${answer.cars.length === 1 ? 'the car' : `${answer.cars.length} cars`} in chat`
          : answer.bookingAction
            ? 'Open the booking panel in chat'
            : null;
      present({text, words: splitWords(text), extra}, true);
    },
    [present],
  );

  /** What was heard when listening stopped: send it, or wait for another tap. */
  const handleHeard = useCallback(
    (text: string) => {
      stopMeter();
      if (retryWithoutMeterRef.current) {
        retryWithoutMeterRef.current = false;
        listenRef.current();
        return;
      }
      const question = text.trim();
      if (!question) {
        setPhase('idle');
        setHint((current) => current ?? "I didn't catch that. Tap the orb and try again.");
        return;
      }
      if (isReplyingRef.current) {
        setPhase('idle');
        setHint('One moment, Rizz is still answering.');
        return;
      }
      setReply(null);
      setSpokenIndex(-1);
      setPhase('thinking');
      void awaitAnswer(onSend(question));
    },
    [stopMeter, isReplyingRef, awaitAnswer, onSend],
  );

  // The speech callbacks always reach the newest handlers.
  useLayoutEffect(() => {
    listenRef.current = listen;
    heardRef.current = handleHeard;
  });

  // Opened by a tap: unlock speech (iOS needs it), then start listening.
  useLayoutEffect(() => {
    openRef.current = true;
    unlock();
    closeButtonRef.current?.focus();
    listenRef.current();
    return () => {
      openRef.current = false;
    };
  }, [unlock]);

  // A modal: the app behind is inert, and Escape closes.
  useEffect(() => {
    const appRoot = document.getElementById(APP_CONTENT_ID);
    const wasInert = appRoot?.inert ?? false;
    if (appRoot) appRoot.inert = true;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (appRoot) appRoot.inert = wasInert;
    };
  }, [onClose]);

  /** The orb and the big button: talk, send, or interrupt. */
  const handlePrimary = () => {
    if (phase === 'listening') stopListening();
    else if (phase === 'idle' || phase === 'speaking') listen();
  };

  const toggleSpeech = () => {
    const turningOff = speakReplies;
    setSpeakReplies(!turningOff);
    if (turningOff && phase === 'speaking') {
      // Muted mid-reply: show the rest at once and carry on hands-free.
      cancelSpeech();
      setSpokenIndex(reply?.words.length ?? -1);
      listen();
    }
  };

  const retry = () => {
    if (!reply?.errorId) return;
    setHint(null);
    setReply(null);
    setPhase('thinking');
    void awaitAnswer(onRetry(reply.errorId));
  };

  const layer = document.getElementById(SHEET_LAYER_ID) ?? document.body;

  return createPortal(
    <div
      ref={sceneRef}
      role="dialog"
      aria-modal="true"
      aria-label="Talk to Rizz"
      data-phase={phase}
      className="voice-scene animate-voice-in pointer-events-auto absolute inset-0 flex flex-col overflow-hidden text-white"
    >
      <div aria-hidden="true" className="voice-aurora pointer-events-none absolute inset-0">
        <div className="voice-blob voice-blob-1" />
        <div className="voice-blob voice-blob-2" />
        <div className="voice-blob voice-blob-3" />
      </div>
      <OrbMotion sceneRef={sceneRef} phase={phase} levelRef={levelRef} pulseRef={pulseRef} />

      <header className="relative flex items-center justify-between px-4 pt-[calc(14px+env(safe-area-inset-top,0px))]">
        <p className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.01em]">
          Rizz
          <span className="rounded-full bg-white/12 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/80">
            Voice
          </span>
        </p>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label="Close voice mode"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <X className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col items-center px-6">
        <div className="flex flex-[1.1] items-center justify-center pt-4">
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={handlePrimary}
            className="voice-orb cursor-pointer rounded-full focus:outline-none"
          >
            <span className="voice-orb-ring voice-orb-ring-3" />
            <span className="voice-orb-ring voice-orb-ring-2" />
            <span className="voice-orb-ring voice-orb-ring-1" />
            <span className="voice-orb-core">
              <span className="voice-orb-swirl" />
              <span className="voice-orb-gloss" />
            </span>
          </button>
        </div>

        <p
          role="status"
          className="flex h-6 items-center gap-0.5 text-[13px] font-semibold uppercase tracking-[0.14em] text-white/75"
        >
          {STATUS[phase]}
          {phase === 'listening' || phase === 'thinking' ? (
            <span aria-hidden="true" className="ml-0.5 flex">
              <span className="voice-dot">.</span>
              <span className="voice-dot">.</span>
              <span className="voice-dot">.</span>
            </span>
          ) : null}
        </p>

        <div className="mt-4 flex w-full min-h-0 flex-1 flex-col items-center overflow-y-auto pb-3 text-center [mask-image:linear-gradient(to_bottom,transparent,black_12px,black_calc(100%-16px),transparent)]">
          {heard ? (
            <p
              className={`max-w-[34ch] text-[15px] leading-snug ${
                phase === 'listening' ? 'text-white/90' : 'text-white/55'
              }`}
            >
              &ldquo;{heard}&rdquo;
            </p>
          ) : phase === 'listening' ? (
            <p className="max-w-[30ch] text-[15px] leading-snug text-white/55">
              Ask about cars, test drives or your bookings.
            </p>
          ) : null}

          {reply ? (
            <p
              aria-live="polite"
              className="mt-3 max-w-[32ch] text-[19px] font-medium leading-[1.45] tracking-[-0.01em]"
            >
              {reply.words.map((word, index) => (
                <span
                  key={word.start}
                  className="voice-word"
                  data-spoken={index <= spokenIndex || phase !== 'speaking'}
                >
                  {word.text}{' '}
                </span>
              ))}
            </p>
          ) : null}

          {hint ? <p className="mt-3 max-w-[30ch] text-[14px] text-white/70">{hint}</p> : null}

          {reply?.extra ? (
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-full bg-white/14 px-4 py-2 text-[13.5px] font-semibold text-white backdrop-blur transition-colors hover:bg-white/22 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              {reply.extra}
            </button>
          ) : null}
          {reply?.errorId ? (
            <button
              type="button"
              onClick={retry}
              disabled={isReplying}
              className="mt-4 rounded-full bg-white/14 px-4 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-white/22 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              Try again
            </button>
          ) : null}
        </div>
      </div>

      <footer className="relative flex items-center justify-center gap-7 px-6 pb-[calc(26px+env(safe-area-inset-bottom,0px))] pt-2">
        <button
          type="button"
          onClick={toggleSpeech}
          aria-pressed={speakReplies}
          aria-label={speakReplies ? 'Mute Rizz’s voice' : 'Let Rizz speak replies'}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          {speakReplies ? (
            <Volume2 className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          ) : (
            <VolumeX className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={handlePrimary}
          disabled={phase === 'thinking'}
          aria-label={
            phase === 'listening'
              ? 'Done talking'
              : phase === 'speaking'
                ? 'Interrupt and talk'
                : phase === 'thinking'
                  ? 'Rizz is thinking'
                  : 'Talk'
          }
          className={`flex h-[68px] w-[68px] items-center justify-center rounded-full shadow-[0_8px_30px_rgba(0,0,0,0.35)] transition-all duration-200 active:scale-95 disabled:opacity-70 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40 ${
            phase === 'listening' ? 'bg-white text-[#1a120e]' : 'bg-white/90 text-[#1a120e]'
          }`}
        >
          {phase === 'listening' ? (
            <Square className="h-5 w-5" fill="currentColor" strokeWidth={0} aria-hidden="true" />
          ) : phase === 'thinking' ? (
            <Spinner />
          ) : (
            <Mic className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Type instead"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <Keyboard className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        </button>
      </footer>
    </div>,
    layer,
  );
}

/**
 * Drives the scene every frame: --energy from the voice (mic level while
 * listening, word pulses while Rizz speaks, a slow breath otherwise) and
 * --spin for the orb's swirl. Writes CSS variables directly, so the motion
 * never re-renders React.
 */
function OrbMotion({
  sceneRef,
  phase,
  levelRef,
  pulseRef,
}: {
  sceneRef: RefObject<HTMLDivElement | null>;
  phase: Phase;
  levelRef: RefObject<number>;
  pulseRef: RefObject<number>;
}) {
  const phaseRef = useLatestRef(phase);
  const reduceMotion = useMemo(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    [],
  );

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    let frame = 0;
    let last = performance.now();
    let time = 0;
    let energy = 0;
    let angle = 0;
    const calm = reduceMotion ? 0.35 : 1;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      time += dt;
      const level = levelRef.current ?? 0;
      pulseRef.current = (pulseRef.current ?? 0) * 0.9;
      const pulse = pulseRef.current;

      let target: number;
      let spinSpeed: number; // degrees per second
      switch (phaseRef.current) {
        case 'listening':
          target = 0.1 + level * 0.9 + Math.sin(time * 2.2) * 0.04;
          spinSpeed = 40 + level * 200;
          break;
        case 'thinking':
          target = 0.22 + Math.sin(time * 3.4) * 0.12;
          spinSpeed = 260;
          break;
        case 'speaking':
          // Word pulses where the browser reports them, a speaking rhythm otherwise.
          target = 0.3 + Math.max(pulse * 0.5, Math.abs(Math.sin(time * 7)) * 0.24);
          spinSpeed = 90;
          break;
        default:
          target = 0.06 + Math.sin(time * 1.4) * 0.05;
          spinSpeed = 14;
      }
      energy += (target * calm - energy) * 0.2;
      angle = (angle + spinSpeed * calm * dt) % 360;
      scene.style.setProperty('--energy', energy.toFixed(3));
      scene.style.setProperty('--spin', `${angle.toFixed(1)}deg`);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [sceneRef, levelRef, pulseRef, phaseRef, reduceMotion]);

  return null;
}
