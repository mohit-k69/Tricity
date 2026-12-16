import {useCallback, useEffect, useRef} from 'react';
import {chooseVoice, splitSentences} from '../utils/voiceText';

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
 * Speaks text aloud with the voices built into the browser or phone (no
 * voice service to set up). Picks an Indian English voice where there is one.
 */
export function useSpeechSynthesis() {
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  // Held so the browser doesn't garbage-collect them mid-sentence (a Chrome
  // bug that otherwise skips `end`).
  const utterancesRef = useRef<SpeechSynthesisUtterance[]>([]);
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
    utterancesRef.current = [];
    // Cancelling an idle synthesizer can make Chrome drop the next utterance.
    if (isSupported() && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speak = useCallback(
    (text: string, {onBoundary, onEnd}: SpeakOptions = {}) => {
      cancel();
      if (!isSupported() || !text.trim()) {
        onEnd?.();
        return;
      }
      // Only the current reply may report back: cancel() or a newer speak()
      // clears finishRef, so late events from this one are ignored.
      const finish = () => {
        if (finishRef.current !== finish) return;
        finishRef.current = null;
        window.clearTimeout(watchdogRef.current);
        onEnd?.();
      };
      finishRef.current = finish;

      // One utterance per sentence, all queued at once: the first sentence
      // starts speaking without waiting for the whole reply to be prepared,
      // and long replies dodge Chrome's cut-off after ~15 seconds.
      const sentences = splitSentences(text);
      let remaining = sentences.length;
      utterancesRef.current = sentences.map((sentence) => {
        const utterance = new SpeechSynthesisUtterance(sentence.text);
        utterance.lang = voiceRef.current?.lang ?? 'en-IN';
        if (voiceRef.current) utterance.voice = voiceRef.current;
        utterance.rate = 1.04;
        utterance.pitch = 1;
        utterance.onend = () => {
          remaining -= 1;
          if (remaining === 0) finish();
        };
        utterance.onerror = finish;
        utterance.onboundary = (event) => {
          if (finishRef.current !== finish) return;
          if (event.name === 'word' || event.name === undefined) {
            onBoundary?.(sentence.start + event.charIndex);
          }
        };
        return utterance;
      });

      // Some browsers never fire `end`: give up a little after it should be done.
      const words = text.split(/\s+/).length;
      watchdogRef.current = window.setTimeout(finish, 4000 + words * 550);

      for (const utterance of utterancesRef.current) window.speechSynthesis.speak(utterance);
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
