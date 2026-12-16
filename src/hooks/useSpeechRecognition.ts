import {useCallback, useEffect, useRef, useState} from 'react';
import {useLatestRef} from './useLatestRef';

/**
 * Thin wrapper over the browser Web Speech API (Chrome, Edge, Safari).
 * Firefox has no support, so callers should check `isSupported`.
 */

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const speechWindow = window as typeof window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

/** True when this browser can turn speech into text (Chrome, Edge, Safari; not Firefox). */
export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

function describeSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access is blocked. Allow it in your browser settings.';
    case 'no-speech':
      return "Didn't catch that. Tap the mic and try again.";
    case 'audio-capture':
      return 'No microphone found.';
    case 'network':
      return 'Voice input needs an internet connection.';
    default:
      return 'Voice input stopped. Please try again.';
  }
}

interface UseSpeechRecognitionOptions {
  /** Called with the full transcript so far (interim results included). */
  onTranscript: (transcript: string) => void;
  /** A friendly message, plus the browser's error code (e.g. "no-speech"). */
  onError?: (message: string, code: string) => void;
  /**
   * Called once listening stops (the speaker paused, `stop()` was called or
   * an error ended it) with the final transcript, '' when nothing was heard.
   * Not called after `abort()`.
   */
  onEnd?: (transcript: string) => void;
  /**
   * End as soon as the speaker has paused this long (ms) after saying
   * something, instead of waiting for the browser to decide, which can take
   * a second or more. Off by default (dictation waits for the browser).
   */
  endAfterSilenceMs?: number;
  lang?: string;
}

export function useSpeechRecognition({
  onTranscript,
  onError,
  onEnd,
  endAfterSilenceMs,
  lang = 'en-IN',
}: UseSpeechRecognitionOptions) {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const isSupported = getSpeechRecognitionConstructor() !== null;

  // Keep the latest callbacks without restarting recognition on every render.
  const onTranscriptRef = useLatestRef(onTranscript);
  const onErrorRef = useLatestRef(onError);
  const onEndRef = useLatestRef(onEnd);

  /** Stops listening and reports what was heard (onEnd). */
  const stop = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  /** Stops listening and drops what was heard (no onEnd). */
  const abort = useCallback(() => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    recognition?.abort();
    setIsListening(false);
  }, []);

  const start = useCallback(() => {
    const Recognition = getSpeechRecognitionConstructor();
    if (!Recognition) {
      onErrorRef.current?.("Voice input isn't supported in this browser.", 'not-supported');
      return;
    }

    const previous = recognitionRef.current;
    recognitionRef.current = null;
    previous?.abort();
    const recognition = new Recognition();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = false;
    let heard = '';
    let silenceTimer: ReturnType<typeof setTimeout> | undefined;

    /** Done listening: reports what was heard, once, however it ended. */
    const finish = () => {
      clearTimeout(silenceTimer);
      // Ended by abort(), or replaced by a newer start(): stay quiet.
      if (recognitionRef.current !== recognition) return false;
      recognitionRef.current = null;
      setIsListening(false);
      onEndRef.current?.(heard);
      return true;
    };
    /** Ends now with what was heard, without waiting for the browser. */
    const finishEarly = () => {
      if (finish()) recognition.abort();
    };

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      heard = transcript.trim();
      onTranscriptRef.current(heard);

      if (endAfterSilenceMs === undefined || !heard) return;
      clearTimeout(silenceTimer);
      const latest = event.results[event.results.length - 1];
      if (latest?.isFinal) finishEarly();
      else silenceTimer = setTimeout(finishEarly, endAfterSilenceMs);
    };

    recognition.onerror = (event) => {
      if (event.error !== 'aborted') {
        onErrorRef.current?.(describeSpeechError(event.error), event.error);
      }
    };

    recognition.onend = () => {
      finish();
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      onErrorRef.current?.('Voice input stopped. Please try again.', 'start-failed');
    }
  }, [lang, endAfterSilenceMs, onTranscriptRef, onErrorRef, onEndRef]);

  // Stop listening if the screen unmounts mid-dictation.
  useEffect(
    () => () => {
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      recognition?.abort();
    },
    [],
  );

  return {isSupported, isListening, start, stop, abort};
}
