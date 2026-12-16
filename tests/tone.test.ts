import assert from 'node:assert/strict';
import {test} from 'node:test';
import {isInsulting, lastUserText, normaliseForTone} from '../supabase/functions/chat/tone.ts';

test('insults in English and Hinglish are spotted', () => {
  for (const message of [
    'you are bastard idiot',
    'You IDIOT!!',
    'this is bullshit',
    'stupid bot',
    'shut up',
    'f**k off',
    'what the f*ck',
    'sh*t service',
    'you 1d10t',
    'tu chutiya hai kya',
    'bewakoof bot',
    'pagal hai kya, nalayak',
  ]) {
    assert.ok(isInsulting(message), message);
  }
});

test('everyday car talk is not mistaken for an insult', () => {
  for (const message of [
    'Help me manage my test-drive bookings',
    'Cancel my booking for Friday',
    'I need space for my kutta in the boot',
    'Looking for a car for my saala',
    "I'm unsure bc my budget is tight",
    'Does the gearbox jerk in traffic?',
    'SUV under 15 lakh in Mohali',
    'Is the Scunthorpe edition available?',
    'Show me hatchbacks',
    '',
  ]) {
    assert.ok(!isInsulting(message), message);
  }
  assert.ok(!isInsulting(undefined));
  assert.ok(!isInsulting(42));
});

test('look-alike characters are undone before matching', () => {
  assert.equal(normaliseForTone('St00pid!!'), 'stoopid');
  assert.equal(normaliseForTone('  b!tch '), 'bitch');
});

test('only the newest user message is checked', () => {
  assert.equal(lastUserText([{role: 'user', content: 'hi'}]), 'hi');
  assert.equal(
    lastUserText([
      {role: 'user', content: 'you idiot'},
      {role: 'assistant', content: 'Sorry about that'},
    ]),
    null,
  );
  assert.equal(lastUserText([]), null);
});
