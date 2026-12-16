import {useCallback, useEffect, useRef} from 'react';
import {chooseVoice} from '../utils/voiceText';

interface SpeakOptions {
  /** Character index of each word as it starts (where the browser reports it). */
  onBoundary?: (charIndex: number) => void;
  /** Called once when speaking ends or fails; not after cancel() or a newer speak(). */
  onEnd?: () => void;
}

const isSupported = () =>
  typeof window !== 'undefined' &&
  'speechSynthesis' in window &&
  'SpeechSynthesisUtterance' in window;

/**
 * Speaks text aloud with the browser's own voices (no audio leaves the
 * device). Picks an Indian English voice where there is one.
 */
export function useSpeechSynthesis() {
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  // Held so the browser doesn't garbage-collect it mid-sentence (a Chrome bug
  // that otherwise skips `end`).
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const finishRef = useRef<(() => void) | null>(null);
  const watchdogRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!isSupported()) return;
    const pick = () => {
      voiceRef.current = chooseVoice(window.speechSynthesis.getVoices());
    };
    pick();
    window.speechSynthesis.addEventListener('voiceschanged', pick);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', pick);
  }, []);

  /** Stops speaking at once. The cut-off utterance reports nothing. */
  const cancel = useCallback(() => {
    window.clearTimeout(watchdogRef.current);
    finishRef.current = null;
    utteranceRef.current = null;
    if (isSupported()) window.speechSynthesis.cancel();
  }, []);

  const speak = useCallback(
    (text: string, {onBoundary, onEnd}: SpeakOptions = {}) => {
      cancel();
      if (!isSupported() || !text.trim()) {
        onEnd?.();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voiceRef.current?.lang ?? 'en-IN';
      if (voiceRef.current) utterance.voice = voiceRef.current;
      utterance.rate = 1.04;
      utterance.pitch = 1;

      // Only the current utterance may report back: cancel() or a newer
      // speak() clears finishRef, so late events from this one are ignored.
      const finish = () => {
        if (finishRef.current !== finish) return;
        finishRef.current = null;
        window.clearTimeout(watchdogRef.current);
        onEnd?.();
      };
      finishRef.current = finish;
      utterance.onend = finish;
      utterance.onerror = finish;
      utterance.onboundary = (event) => {
        if (finishRef.current !== finish) return;
        if (event.name === 'word' || event.name === undefined) onBoundary?.(event.charIndex);
      };
      // Some browsers never fire `end`: give up a little after it should be done.
      const words = text.split(/\s+/).length;
      watchdogRef.current = window.setTimeout(finish, 4000 + words * 550);

      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    },
    [cancel],
  );

  /**
   * Call from a tap: iOS Safari only lets a page speak after it has spoken
   * once in response to the user, so this says nothing, quietly.
   */
  const unlock = useCallback(() => {
    if (!isSupported()) return;
    const silent = new SpeechSynthesisUtterance(' ');
    silent.volume = 0;
    window.speechSynthesis.speak(silent);
  }, []);

  useEffect(() => cancel, [cancel]);

  return {isSupported: isSupported(), speak, cancel, unlock};
}
