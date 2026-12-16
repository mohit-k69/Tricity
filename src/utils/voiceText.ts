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

/** One word of a reply and where it starts, for highlighting while it's spoken. */
export interface SpokenWord {
  text: string;
  start: number;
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
