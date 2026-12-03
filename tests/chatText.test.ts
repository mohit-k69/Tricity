import assert from 'node:assert/strict';
import {test} from 'node:test';
import {assistantLayout, parseReply, parseSpans, splitLeadSentence} from '../src/utils/chatText.ts';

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

test('lead sentence: first sentence of the first line; prices and abbreviations kept whole', () => {
  assert.deepEqual(
    splitLeadSentence(
      "We don't have a black SUV under ₹20 lakh right now, but here are our options. The Creta at ₹14.52 Lakh is the pick.\n\nShall I book a drive?",
    ),
    {
      lead: "We don't have a black SUV under ₹20 lakh right now, but here are our options.",
      rest: 'The Creta at ₹14.52 Lakh is the pick.\n\nShall I book a drive?',
    },
  );
  assert.deepEqual(splitLeadSentence('Here are the closest matches for you:\n- Creta\n- Seltos'), {
    lead: 'Here are the closest matches for you:',
    rest: '- Creta\n- Seltos',
  });
  assert.equal(
    splitLeadSentence('Budget around Rs. 8 lakh works, e.g. the Baleno. Want automatics?').lead,
    'Budget around Rs. 8 lakh works, e.g. the Baleno.',
  );
  assert.deepEqual(splitLeadSentence('Two great picks'), {lead: 'Two great picks', rest: ''});
  // A reply that opens with a list has no opener: the cards go straight to the top.
  assert.deepEqual(splitLeadSentence('- Creta\n- Seltos'), {lead: '', rest: '- Creta\n- Seltos'});
});

test('layout with cars: opener, then cards, then follow-up (single reply string)', () => {
  const layout = assistantLayout({
    text: 'Here are the closest matches for you. The Nexon EV suits city runs to Sector 17. Want to compare them on a Zirakpur drive?',
    hasCars: true,
  });
  assert.deepEqual(layout.order, ['intro', 'cars', 'body']);
  assert.equal(layout.intro, 'Here are the closest matches for you.');
  assert.equal(
    layout.body,
    'The Nexon EV suits city runs to Sector 17. Want to compare them on a Zirakpur drive?',
  );
});

test('layout with cars: structured intro / follow-up from the backend win', () => {
  const layout = assistantLayout({
    text: 'ignored when intro is given',
    intro: 'Here are our options under ₹20 lakh:',
    followUp: 'Would you be open to other colours?',
    hasCars: true,
  });
  assert.deepEqual(layout, {
    intro: 'Here are our options under ₹20 lakh:',
    body: 'Would you be open to other colours?',
    order: ['intro', 'cars', 'body'],
  });
  assert.deepEqual(assistantLayout({text: '', intro: 'Two picks:', hasCars: true}).order, [
    'intro',
    'cars',
  ]);
});

test('layout with cars only: cards first; without cars: plain text as before', () => {
  assert.deepEqual(assistantLayout({text: '', hasCars: true}).order, ['cars']);
  assert.deepEqual(
    assistantLayout({text: 'Our warranty covers 1 year. Anything else?', hasCars: false}),
    {intro: '', body: 'Our warranty covers 1 year. Anything else?', order: ['body']},
  );
});
