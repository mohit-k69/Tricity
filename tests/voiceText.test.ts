import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  chooseVoice,
  speakableText,
  splitSentences,
  splitWords,
  wordIndexAt,
} from '../src/utils/voiceText.ts';

test('replies are spoken without markdown, bullets, links or notes', () => {
  assert.equal(
    speakableText(
      'The **Creta** is a great pick\n\n- Smooth diesel\n- 7 seats\n1. Book a test drive',
    ),
    'The Creta is a great pick. Smooth diesel. 7 seats. Book a test drive.',
  );
  assert.equal(
    speakableText('See https://example.com for more [Cars shown: CAR-001]'),
    'See for more.',
  );
  assert.equal(speakableText('Thu, 24 Dec · Mohali'), 'Thu, 24 Dec, Mohali.');
  assert.equal(speakableText('Ready? '), 'Ready?');
  assert.equal(speakableText(''), '');
  assert.equal(speakableText('5 * 3 = 15'), '5 * 3 = 15.');
});

test('Rizz prefers an Indian English voice, then a natural-sounding English one', () => {
  const voices = [
    {lang: 'fr-FR', name: 'Thomas'},
    {lang: 'en-US', name: 'Alex'},
    {lang: 'en-GB', name: 'Google UK English Female'},
    {lang: 'en-IN', name: 'Rishi'},
    {lang: 'en-IN', name: 'Google हिन्दी English (India) Natural'},
  ];
  assert.equal(chooseVoice(voices)?.name, 'Google हिन्दी English (India) Natural');
  assert.equal(chooseVoice(voices.slice(0, 3))?.name, 'Google UK English Female');
  assert.equal(chooseVoice([{lang: 'en_ZA', name: 'Tessa'}])?.name, 'Tessa');
  assert.equal(chooseVoice([{lang: 'hi-IN', name: 'Lekha'}]), null);
  assert.equal(chooseVoice([]), null);
});

test('the word being spoken is found from a boundary position', () => {
  const words = splitWords('Hi there, Asha!');
  assert.deepEqual(
    words.map((w) => [w.text, w.start]),
    [
      ['Hi', 0],
      ['there,', 3],
      ['Asha!', 10],
    ],
  );
  assert.equal(wordIndexAt(words, 0), 0);
  assert.equal(wordIndexAt(words, 4), 1);
  assert.equal(wordIndexAt(words, 10), 2);
  assert.equal(wordIndexAt(words, 99), 2);
  assert.equal(wordIndexAt([], 3), -1);
});

test('replies are cut into sentences that remember where they start', () => {
  const text = 'Sure! The Creta is 14.5 lakh. Want to see it?  Great';
  const sentences = splitSentences(text);
  assert.deepEqual(
    sentences.map((sentence) => sentence.text),
    ['Sure!', 'The Creta is 14.5 lakh.', 'Want to see it?', 'Great'],
  );
  for (const sentence of sentences) {
    assert.equal(text.slice(sentence.start, sentence.start + sentence.text.length), sentence.text);
  }
  assert.deepEqual(splitSentences(''), []);
  assert.deepEqual(splitSentences('No full stop'), [{text: 'No full stop', start: 0}]);
});
