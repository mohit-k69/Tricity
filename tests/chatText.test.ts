import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseReply, parseSpans} from '../src/utils/chatText.ts';

test('bold spans; stray asterisks stay as typed', () => {
  assert.deepEqual(parseSpans('The **Creta** is great'), [
    {text: 'The '},
    {text: 'Creta', bold: true},
    {text: ' is great'},
  ]);
  assert.deepEqual(parseSpans('5 * 3'), [{text: '5 * 3'}]);
});

test('paragraphs, bullet and numbered lists', () => {
  const blocks = parseReply(
    'Here are two options:\n\n- **Nexon EV**: 452 km\n* Creta\n\n1. Book\n2. Visit\n\nThanks!',
  );
  assert.deepEqual(
    blocks.map((block) => block.type),
    ['paragraph', 'list', 'list', 'paragraph'],
  );
  const [, bullets, numbered] = blocks;
  assert.ok(bullets.type === 'list' && !bullets.ordered && bullets.items.length === 2);
  assert.ok(numbered.type === 'list' && numbered.ordered && numbered.items.length === 2);
});

test('headings read as plain text, CRLF handled', () => {
  assert.deepEqual(parseReply('## Policy\r\nSeven days.'), [
    {type: 'paragraph', spans: [{text: 'Policy\nSeven days.'}]},
  ]);
});
