/** A run of reply text, optionally bold (from **markdown**). */
export interface TextSpan {
  text: string;
  bold?: boolean;
}

export type ReplyBlock =
  {type: 'paragraph'; spans: TextSpan[]} | {type: 'list'; ordered: boolean; items: TextSpan[][]};

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;

/** Splits "**bold** text" into spans; stray asterisks stay as typed. */
export function parseSpans(line: string): TextSpan[] {
  const spans: TextSpan[] = [];
  const pattern = /\*\*(.+?)\*\*/g;
  let last = 0;
  for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
    if (match.index > last) spans.push({text: line.slice(last, match.index)});
    spans.push({text: match[1], bold: true});
    last = match.index + match[0].length;
  }
  if (last < line.length) spans.push({text: line.slice(last)});
  return spans.length ? spans : [{text: ''}];
}

/**
 * Light, safe formatting for assistant replies: paragraphs, bullet and
 * numbered lists, and bold. Everything renders as plain React text (no HTML).
 */
export function parseReply(text: string): ReplyBlock[] {
  const blocks: ReplyBlock[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) blocks.push({type: 'paragraph', spans: parseSpans(paragraph.join('\n'))});
    paragraph = [];
  };

  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.replace(/^#{1,6}\s+/, ''); // headings read as plain lines
    const bullet = line.match(BULLET);
    const numbered = bullet ? null : line.match(NUMBERED);
    if (bullet || numbered) {
      flushParagraph();
      const ordered = Boolean(numbered);
      const item = parseSpans((bullet ?? numbered)![1].trim());
      const previous = blocks[blocks.length - 1];
      if (previous?.type === 'list' && previous.ordered === ordered) previous.items.push(item);
      else blocks.push({type: 'list', ordered, items: [item]});
    } else if (line.trim() === '') {
      flushParagraph();
    } else {
      paragraph.push(line.trim());
    }
  }
  flushParagraph();
  return blocks;
}

/** Where each part of an assistant message goes, top to bottom. */
export type AssistantSection = 'intro' | 'cars' | 'body';

export interface AssistantLayout {
  /** One line above the cars (empty when there are no cars or no opener). */
  intro: string;
  /** Everything else: comparison and follow-up question (below the cars). */
  body: string;
  order: AssistantSection[];
}

// Words whose trailing dot doesn't end a sentence ("Rs. 5 lakh", "e.g. Creta").
const ABBREVIATIONS = /(?:^|[\s(])(?:rs|e\.g|i\.e|approx|no|vs|etc|dr|mr|mrs|ms|st|sec|ph)\.$/i;
const LIST_LINE = /^\s*(?:[-*•]|\d+[.)])\s+/;

/**
 * Splits a reply into its first sentence and the rest. The opener comes from
 * the first line only; a reply that starts with a list has no opener.
 */
export function splitLeadSentence(text: string): {lead: string; rest: string} {
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  const lineEnd = normalized.indexOf('\n');
  const firstLine = (lineEnd === -1 ? normalized : normalized.slice(0, lineEnd)).trim();
  const afterLine = lineEnd === -1 ? '' : normalized.slice(lineEnd + 1);
  if (!firstLine || LIST_LINE.test(firstLine) || /^#{1,6}\s/.test(firstLine)) {
    return {lead: '', rest: normalized};
  }

  // A sentence ends at . ! ? or : followed by a space (so "₹14.52" never splits).
  const boundary = /[.!?:](?=\s)/g;
  for (let match = boundary.exec(firstLine); match; match = boundary.exec(firstLine)) {
    const candidate = firstLine.slice(0, match.index + 1);
    if (match[0] === '.' && ABBREVIATIONS.test(candidate)) continue;
    // Keep a blank line before the next paragraph so it still reads as one.
    const separator = /^[ \t]*\n/.test(afterLine) ? '\n\n' : '\n';
    const rest = [firstLine.slice(match.index + 1).trim(), afterLine.trim()]
      .filter(Boolean)
      .join(separator);
    return {lead: candidate.trim(), rest};
  }
  return {lead: firstLine, rest: afterLine.trim()};
}

/**
 * Card-first layout. With cars: a one-line opener, then the cards, then the
 * comparison and follow-up question. Uses the backend's `intro` / `followUp`
 * when it sent them, otherwise splits a single `text` after its first
 * sentence. Without cars the reply reads as plain text, as before.
 */
export function assistantLayout({
  text,
  intro,
  followUp,
  hasCars,
}: {
  text: string;
  intro?: string;
  followUp?: string;
  hasCars: boolean;
}): AssistantLayout {
  if (!hasCars) return {intro: '', body: text.trim(), order: text.trim() ? ['body'] : []};

  const split = intro?.trim()
    ? {lead: intro.trim(), rest: (followUp ?? '').trim()}
    : splitLeadSentence(text);
  const order: AssistantSection[] = [];
  if (split.lead) order.push('intro');
  order.push('cars');
  if (split.rest) order.push('body');
  return {intro: split.lead, body: split.rest, order};
}
