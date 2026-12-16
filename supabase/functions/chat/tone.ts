/**
 * Spotting an insult in the buyer's message, so Rizz answers it like a calm
 * showroom executive (no booking panel, no cars, no list of options).
 * Kept free of Deno APIs so the app's Node tests can check it
 * (tests/tone.test.ts). The model also reads tone from the words itself;
 * this only makes sure an obvious insult never gets a menu back.
 */

/**
 * Insults in English and Hinglish, as whole words after normalising. Words
 * with an everyday meaning are left out on purpose: "saala" (brother-in-law),
 * "kutta" (dog), "bc" (because), "jerk" (a jerky gearbox).
 */
const INSULT_WORDS = [
  // English
  'idiot',
  'idiots',
  'stupid',
  'moron',
  'dumb',
  'dumbass',
  'bastard',
  'bitch',
  'asshole',
  'arsehole',
  'loser',
  'retard',
  'retarded',
  'fuck',
  'fucking',
  'fucker',
  'fck',
  'fk',
  'wtf',
  'shit',
  'shitty',
  'bullshit',
  'crap',
  'scumbag',
  // Hinglish
  'chutiya',
  'chutiye',
  'chutia',
  'bhosdike',
  'bhosdi',
  'madarchod',
  'behenchod',
  'bhenchod',
  'gandu',
  'harami',
  'haramkhor',
  'kamina',
  'kamine',
  'bewakoof',
  'bevakoof',
  'bewkoof',
  'ullu',
  'gadha',
  'gadhe',
  'nalayak',
  'tatti',
];

/** Insulting phrases (normalised, matched on word boundaries). */
const INSULT_PHRASES = [
  'shut up',
  'screw you',
  'go to hell',
  'hate you',
  'you suck',
  'you are useless',
  'you re useless',
  'youre useless',
  'useless bot',
  'stupid bot',
  'dumb bot',
];

const WORDS = new Set(INSULT_WORDS);

/** Lower case, common look-alike characters undone, letters and single spaces only. */
export function normaliseForTone(text: string): string {
  return (
    text
      .toLowerCase()
      // Masked swears: "f**k", "sh*t", "b!tch".
      .replace(/f[*#@!_.-]+c?k/g, 'fuck')
      .replace(/sh[*#@!_.-]+t/g, 'shit')
      .replace(/b[*#@!1i]tch/g, 'bitch')
      // Leetspeak inside words: "1d10t", "st00pid".
      .replace(
        /[0-9@$]/g,
        (c) =>
          ({'0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's'})[c] ??
          ' ',
      )
      .replace(/[^a-z]+/g, ' ')
      .trim()
  );
}

/** True when the message insults Rizz or the buyer is swearing at the chat. */
export function isInsulting(text: unknown): boolean {
  if (typeof text !== 'string' || !text.trim()) return false;
  const clean = normaliseForTone(text);
  if (!clean) return false;
  if (clean.split(' ').some((word) => WORDS.has(word))) return true;
  const padded = ` ${clean} `;
  return INSULT_PHRASES.some((phrase) => padded.includes(` ${phrase} `));
}

/** The newest user message's text, if the newest message is from the user. */
export function lastUserText(
  messages: ReadonlyArray<{role?: unknown; content?: unknown}>,
): string | null {
  const last = messages.at(-1);
  return last?.role === 'user' && typeof last.content === 'string' ? last.content : null;
}
