/** A run of reply text, optionally bold (from **markdown**). */
export interface TextSpan {
  text: string;
  bold?: boolean;
}

export type ReplyBlock =
  | {type: 'paragraph'; spans: TextSpan[]}
  | {type: 'list'; ordered: boolean; items: TextSpan[][]};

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
