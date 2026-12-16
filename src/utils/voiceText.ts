/** Helpers for Rizz's voice mode: what to say aloud and which voice says it. */

/**
 * A reply as it should be spoken: no markdown markers, list bullets, links
 * or bracketed notes; list items and lines become sentences.
 */
export function speakableText(text: string): string {
  return text
    .split('\n')
    .map((line) =>
      line
        .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')
        .replace(/\*\*|__|`/g, '')
        .replace(/(^|\s)[*_](\S[^*_]*?)[*_](?=\s|[.,!?]|$)/g, '$1$2')
        .replace(/\[[^\]]*\]/g, '')
        .replace(/https?:\/\/\S+/g, '')
        .replace(/\s+·\s+/g, ', ')
        .trim(),
    )
    .filter(Boolean)
    .map((line) => (/[.!?…:]$/.test(line) ? line : `${line}.`))
    .join(' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** The parts of a browser voice that matter for choosing one. */
export interface VoiceLike {
  lang: string;
  name: string;
  localService?: boolean;
  default?: boolean;
}

const LANG_PREFERENCE = ['en-in', 'en-gb', 'en-us', 'en-au'];

/**
 * The best English voice for Rizz: Indian English first, then British,
 * American and any other English. Within a language, natural-sounding
 * voices ("Google", "Natural", "Neural", "Premium", "Enhanced") win.
 */
export function chooseVoice<V extends VoiceLike>(voices: readonly V[]): V | null {
  const quality = (voice: V) =>
    /google|natural|neural|premium|enhanced/i.test(voice.name) ? 1 : 0;
  const langRank = (voice: V) => {
    const lang = voice.lang.toLowerCase().replace('_', '-');
    const index = LANG_PREFERENCE.indexOf(lang);
    if (index >= 0) return index;
    return lang.startsWith('en') ? LANG_PREFERENCE.length : -1;
  };
  let best: V | null = null;
  for (const voice of voices) {
    const rank = langRank(voice);
    if (rank < 0) continue;
    if (
      !best ||
      rank < langRank(best) ||
      (rank === langRank(best) && quality(voice) > quality(best))
    ) {
      best = voice;
    }
  }
  return best;
}

/** A piece of a reply and where it starts in the whole text. */
export interface TextSpan {
  text: string;
  start: number;
}

/** One word of a reply, for highlighting while it's spoken. */
export type SpokenWord = TextSpan;

/**
 * A reply cut into sentences, so speech can start on the first one while
 * the rest are queued. "14.5 lakh" and "₹9.5" stay whole: a sentence ends
 * at . ! ? or … followed by a space or the end.
 */
export function splitSentences(text: string): TextSpan[] {
  const sentences: TextSpan[] = [];
  const add = (from: number, to: number) => {
    const piece = text.slice(from, to);
    const trimmed = piece.trim();
    if (trimmed) sentences.push({text: trimmed, start: from + piece.indexOf(trimmed)});
  };
  let start = 0;
  for (const match of text.matchAll(/[.!?…]+["'”’)]*(?=\s|$)/g)) {
    const end = (match.index ?? 0) + match[0].length;
    add(start, end);
    start = end;
  }
  add(start, text.length);
  return sentences;
}

export function splitWords(text: string): SpokenWord[] {
  const words: SpokenWord[] = [];
  for (const match of text.matchAll(/\S+/g)) {
    words.push({text: match[0], start: match.index ?? 0});
  }
  return words;
}

/** Index of the word being spoken at `charIndex` (from a speech boundary event). */
export function wordIndexAt(words: readonly SpokenWord[], charIndex: number): number {
  let index = -1;
  for (let i = 0; i < words.length; i += 1) {
    if (words[i].start <= charIndex) index = i;
    else break;
  }
  return index;
}
