import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateRizzReply, parseBudgetLakh} from '../src/utils/rizzReplies.ts';

const names = (message: string) =>
  generateRizzReply(message).vehicles.map((v) => v.name);

test('parses budgets in lakh', () => {
  assert.equal(parseBudgetLakh('cars under 10 lakh'), 10);
  assert.equal(parseBudgetLakh('budget of ₹8.5L'), 8.5);
  assert.equal(parseBudgetLakh('show me SUVs'), null);
});

test('greeting gets a greeting, unknown question gets help', () => {
  assert.equal(generateRizzReply('hello').vehicles.length, 0);
  assert.match(generateRizzReply('hello').text, /^Hi!/);
  assert.match(generateRizzReply('tell me a joke').text, /I can search/);
});

test('filters by body type and city, handling plurals', () => {
  const reply = generateRizzReply('show me SUVs in Mohali');
  assert.ok(reply.vehicles.length > 0);
  for (const v of reply.vehicles) {
    assert.equal(v.category, 'SUV');
    assert.equal(v.city, 'Mohali');
  }
});

test('respects budget and synonyms', () => {
  for (const v of generateRizzReply('automatic under 12 lakh').vehicles) {
    assert.equal(v.transmission, 'Auto');
    assert.ok(Number.parseFloat(v.priceAmount.replace(/[^\d.]/g, '')) <= 12);
  }
  assert.deepEqual(names('electric cars'), ['Tata Nexon EV']);
});

test('no match explains why', () => {
  const reply = generateRizzReply('creta under 3 lakh');
  assert.equal(reply.vehicles.length, 0);
  assert.match(reply.text, /under ₹3 L/);
});

test('never returns more than 4 cars', () => {
  assert.ok(generateRizzReply('under 50 lakh').vehicles.length <= 4);
});
