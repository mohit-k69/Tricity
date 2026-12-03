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
  onError?: (message: string) => void;
  lang?: string;
}

export function useSpeechRecognition({
  onTranscript,
  onError,
  lang = 'en-IN',
}: UseSpeechRecognitionOptions) {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const isSupported = getSpeechRecognitionConstructor() !== null;

  // Keep the latest callbacks without restarting recognition on every render.
  const onTranscriptRef = useLatestRef(onTranscript);
  const onErrorRef = useLatestRef(onError);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  const start = useCallback(() => {
    const Recognition = getSpeechRecognitionConstructor();
    if (!Recognition) {
      onErrorRef.current?.("Voice input isn't supported in this browser.");
      return;
    }

    recognitionRef.current?.abort();
    const recognition = new Recognition();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      onTranscriptRef.current(transcript.trim());
    };

    recognition.onerror = (event) => {
      if (event.error !== 'aborted') {
        onErrorRef.current?.(describeSpeechError(event.error));
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      onErrorRef.current?.('Voice input stopped. Please try again.');
    }
  }, [lang, onTranscriptRef, onErrorRef]);

  // Stop listening if the screen unmounts mid-dictation.
  useEffect(() => () => recognitionRef.current?.abort(), []);

  return {isSupported, isListening, start, stop};
}
