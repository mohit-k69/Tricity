import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  applySelection,
  baseColor,
  evaluateDiscovery,
  meetsHard,
  mergeProfileUpdate,
  missingSlots,
  parseProfileUpdate,
  quickReplies,
  recordQuestion,
  sanitizeProfile,
  withQuestion,
  type BuyerProfile,
  type ProfileUpdate,
} from '../supabase/functions/chat/discovery.ts';
import {answerChat, type ChatDeps} from '../supabase/functions/chat/handler.ts';
import type {
  CompletionRequest,
  CompletionResult,
  ToolCall,
} from '../supabase/functions/chat/openrouter.ts';
import {
  EMBEDDING_DIMENSIONS,
  type CarFilters,
  type CarRow,
  type RetrievalStore,
} from '../supabase/functions/chat/router.ts';

const car = (id: string, extra: Partial<CarRow> = {}): CarRow => ({
  id,
  make: 'Maker',
  model: id,
  variant: null,
  year: 2022,
  price_inr: 900_000,
  fuel_type: 'Petrol',
  transmission: 'Manual',
  body_type: 'Sedan',
  seating_capacity: 5,
  mileage_kmpl: 18,
  ev_range_km: null,
  city: 'Mohali',
  sector_location: null,
  stock_status: 'available',
  color: 'Polar White',
  summary_description: null,
  image_url: null,
  ...extra,
});

/** A small inventory: sedans in several fuels and colours, a pink one over ₹10 lakh, SUVs, a 7-seater. */
const INVENTORY: CarRow[] = [
  car('VERNA', {price_inr: 960_000, transmission: 'Automatic', mileage_kmpl: 18.6}),
  car('AMAZE', {price_inr: 680_000, color: 'Radiant Red', mileage_kmpl: 18.3}),
  car('DZIRE', {price_inr: 740_000, fuel_type: 'CNG', mileage_kmpl: 31.1, color: 'Magma Grey'}),
  car('AURA', {price_inr: 820_000, fuel_type: 'Diesel', mileage_kmpl: 25.4, color: 'Aqua Teal'}),
  car('CIAZ', {price_inr: 880_000, mileage_kmpl: 20.6, color: 'Pearl White'}),
  car('SLAVIA', {price_inr: 1_250_000, transmission: 'Automatic', color: 'Rose Pink'}),
  car('CRETA', {price_inr: 1_395_000, body_type: 'SUV', fuel_type: 'Diesel'}),
  car('NEXON', {price_inr: 890_000, body_type: 'Compact SUV', transmission: 'Automatic'}),
  car('ERTIGA', {
    price_inr: 990_000,
    body_type: 'MPV',
    fuel_type: 'CNG',
    seating_capacity: 7,
    mileage_kmpl: 26.1,
  }),
];

const PINK_SEDAN: BuyerProfile = {
  shopping: true,
  body_type: 'Sedan',
  max_budget_inr: 1_000_000,
  color: 'pink',
  color_flex: 'strict',
};

// --- Profile and selections --------------------------------------------------

test('the profile from the app keeps only well-formed fields', () => {
  assert.deepEqual(
    sanitizeProfile({
      shopping: true,
      body_type: 'sedan',
      max_budget_inr: '1000000',
      fuel: ['petrol', 'Kerosene', 'CNG'],
      color: 'Rose Pink',
      seats_min: 99,
      usage: 'racing',
      asked: {usage: 1, nonsense: 4},
      last_question: 'fuel',
      extra: 'dropped',
    }),
    {
      shopping: true,
      body_type: 'Sedan',
      max_budget_inr: 1_000_000,
      fuel: ['Petrol', 'CNG'],
      color: 'pink',
      color_flex: 'strict',
      asked: {usage: 1},
      last_question: 'fuel',
    },
  );
  assert.deepEqual(sanitizeProfile('nope'), {});
});

test('manufacturer colour names map to plain colours', () => {
  assert.equal(baseColor('Rose Pink'), 'pink');
  assert.equal(baseColor('Pearl Arctic White'), 'white');
  assert.equal(baseColor('Starry Night'), 'blue');
  assert.equal(baseColor('Magma Grey'), 'grey');
  assert.equal(baseColor('Radiant Red'), 'red');
});

test('a quick reply changes only its own requirement', () => {
  const flexible = applySelection(
    {...PINK_SEDAN, fuel: ['Petrol']},
    {slot: 'color_flex', value: 'any'},
  );
  assert.equal(flexible.color_flex, 'any');
  assert.equal(flexible.color, 'pink', 'the wish is remembered');
  assert.deepEqual(flexible.fuel, ['Petrol']);
  assert.equal(flexible.max_budget_inr, 1_000_000);
  assert.equal(flexible.body_type, 'Sedan');

  assert.equal(applySelection({}, {slot: 'usage', value: 'mixed'}).usage, 'mixed');
  assert.deepEqual(applySelection({}, {slot: 'fuel', value: 'CNG'}).fuel, ['CNG']);
  assert.equal(applySelection({}, {slot: 'fuel', value: 'any'}).fuel, 'any');
  const mileage = applySelection({}, {slot: 'mileage', value: 'high:20'});
  assert.equal(mileage.mileage_priority, 'high');
  assert.equal(mileage.min_mileage, 20);
  assert.equal(applySelection({}, {slot: 'budget', value: '1200000'}).max_budget_inr, 1_200_000);
  const insisted = applySelection(PINK_SEDAN, {slot: 'color_flex', value: 'strict'});
  assert.equal(insisted.color_flex, 'strict');
  assert.equal(insisted.keep_exact, true);
  // Unknown values change nothing.
  assert.deepEqual(applySelection(PINK_SEDAN, {slot: 'fuel', value: 'kerosene'}), PINK_SEDAN);
});

test('a hard requirement changes only when the message is about it', () => {
  // "Yes" to "Would you consider other colours?", read too generously by the model.
  const greedy: ProfileUpdate = {
    color_flexibility: 'any',
    no_preference: ['fuel', 'budget'],
    max_budget_inr: 1_500_000,
    transmission: 'Automatic',
  };
  const {profile, ignored} = mergeProfileUpdate({...PINK_SEDAN, fuel: ['Petrol']}, greedy, {
    guardText: "Yes, I'm flexible.",
    lastQuestion: 'color_flex',
  });
  assert.equal(profile.color_flex, 'any');
  assert.deepEqual(profile.fuel, ['Petrol']);
  assert.equal(profile.max_budget_inr, 1_000_000);
  assert.equal(profile.transmission, undefined);
  assert.deepEqual(new Set(ignored), new Set(['budget', 'fuel', 'transmission']));

  // Explicit changes are applied.
  const budget = mergeProfileUpdate(
    PINK_SEDAN,
    {max_budget_inr: 900_000},
    {
      guardText: 'Actually my budget is only ₹9 lakh',
    },
  );
  assert.equal(budget.profile.max_budget_inr, 900_000);
  const fuel = mergeProfileUpdate(
    {...PINK_SEDAN, fuel: ['Petrol']},
    {fuel: ['CNG']},
    {
      guardText: "Actually, I'd prefer CNG.",
    },
  );
  assert.deepEqual(fuel.profile.fuel, ['CNG']);
  assert.equal(fuel.profile.max_budget_inr, 1_000_000, 'budget kept');

  // A short answer counts for the question just asked.
  const anyFuel = mergeProfileUpdate(
    PINK_SEDAN,
    {no_preference: ['fuel']},
    {
      guardText: "doesn't matter",
      lastQuestion: 'fuel',
    },
  );
  assert.equal(anyFuel.profile.fuel, 'any');

  // "I want a pink sedan" is not insisting; "only pink" is.
  const plain = mergeProfileUpdate(
    {},
    {color: 'pink', keep_requirements: true},
    {
      guardText: 'I want a pink sedan',
    },
  );
  assert.equal(plain.profile.keep_exact, undefined);
  const insist = mergeProfileUpdate(
    PINK_SEDAN,
    {keep_requirements: true},
    {
      guardText: 'Only pink, nothing else.',
    },
  );
  assert.equal(insist.profile.keep_exact, true);
});

test('the extraction tool arguments are cleaned (lakh read as lakh, unknown values dropped)', () => {
  assert.deepEqual(
    parseProfileUpdate({
      intent: 'shopping',
      wants_cars_now: false,
      body_type: 'sedan',
      max_budget_inr: 10,
      fuel: ['Electric', 'Kerosene'],
      color: 'Rose Pink',
      usage: null,
      no_preference: ['transmission', 'mood'],
    }),
    {
      intent: 'shopping',
      body_type: 'Sedan',
      max_budget_inr: 1_000_000,
      fuel: ['EV'],
      color: 'pink',
      no_preference: ['transmission'],
    },
  );
});

// --- The readiness gate ---------------------------------------------------------

test('pink sedan within ₹10 lakh: none in stock → colour question with four options, no cards', () => {
  const discovery = evaluateDiscovery(PINK_SEDAN, INVENTORY);
  assert.equal(discovery.status, 'color_unavailable');
  assert.equal(discovery.ready, false);
  assert.equal(discovery.matching, 0);
  assert.equal(discovery.next?.slot, 'color_flex');
  assert.deepEqual(
    discovery.next?.options.map((option) => option.label),
    [
      'Other colours are fine',
      'Similar shades only',
      'Only my requested colour',
      'Show available colours',
    ],
  );
});

test('colour made flexible → discovery continues (usage next) instead of showing cars', () => {
  const profile = applySelection(PINK_SEDAN, {slot: 'color_flex', value: 'any'});
  const discovery = evaluateDiscovery(profile, INVENTORY);
  assert.equal(discovery.status, 'gathering');
  assert.equal(discovery.ready, false);
  assert.equal(discovery.matching, 5, 'every sedan within ₹10 lakh');
  assert.deepEqual(discovery.missing, ['usage', 'fuel', 'mileage']);
  assert.equal(discovery.next?.options.length, 4);
});

test('"Similar shades only" keeps the colour family, "Show available colours" lists real colours', () => {
  const similar = applySelection(PINK_SEDAN, {slot: 'color_flex', value: 'similar'});
  const matches = INVENTORY.filter((row) => meetsHard(similar, row)).map((row) => row.id);
  assert.deepEqual(matches, ['AMAZE'], 'red is next to pink; white, grey and teal are not');

  const show = applySelection(PINK_SEDAN, {slot: 'color_flex', value: 'show'});
  const discovery = evaluateDiscovery(show, INVENTORY);
  assert.equal(discovery.next?.slot, 'color_choice');
  assert.deepEqual(discovery.colors, ['white', 'red', 'grey', 'blue']);
  assert.deepEqual(
    discovery.next?.options.map((option) => option.label),
    ['White', 'Red', 'Grey', 'Any colour is fine'],
  );
  const chosen = applySelection(show, discovery.next!.options[1]);
  assert.equal(chosen.color, 'red');
  assert.equal(chosen.color_flex, 'strict');
  assert.equal(chosen.show_colors, undefined);
});

test('no similar shade either → asked once more without that option, then never repeated', () => {
  const similar: BuyerProfile = {
    ...PINK_SEDAN,
    fuel: ['Diesel'],
    color_flex: 'similar',
    asked: {color_flex: 1},
  };
  const again = evaluateDiscovery(similar, INVENTORY);
  assert.equal(again.next?.slot, 'color_flex');
  assert.deepEqual(
    again.next?.options.map((option) => option.value),
    ['any', 'strict', 'show'],
  );
  const twice = evaluateDiscovery({...similar, asked: {color_flex: 2}}, INVENTORY);
  assert.equal(twice.status, 'no_match');
  assert.equal(twice.next?.slot, 'relax');
  assert.ok(twice.next?.options.some((option) => option.value === 'color'));
});

test('customer insists on pink → no more questions, nothing relaxed', () => {
  const insisted = applySelection(PINK_SEDAN, {slot: 'color_flex', value: 'strict'});
  const discovery = evaluateDiscovery(insisted, INVENTORY);
  assert.equal(discovery.status, 'no_match');
  assert.equal(discovery.ready, false);
  assert.equal(discovery.next, undefined);
});

test('complete requirements → ready; asking to see cars → ready with the unknowns named', () => {
  const complete: BuyerProfile = {
    shopping: true,
    body_type: 'Sedan',
    max_budget_inr: 1_000_000,
    usage: 'highway',
    fuel: ['Petrol'],
    mileage_priority: 'balanced',
  };
  assert.deepEqual(evaluateDiscovery(complete, INVENTORY), {
    status: 'ready',
    ready: true,
    requested: false,
    matching: 3,
    missing: [],
  });

  const early: BuyerProfile = {shopping: true, body_type: 'SUV', max_budget_inr: 1_500_000};
  assert.equal(evaluateDiscovery(early, INVENTORY).ready, false);
  const requested = evaluateDiscovery(early, INVENTORY, {wantsNow: true});
  assert.equal(requested.ready, true);
  assert.equal(requested.requested, true);
  // Both SUVs quote 18 kmpl: a mileage question wouldn't narrow anything.
  assert.deepEqual(requested.missing, ['usage', 'fuel']);
});

test('a budget change without an amount asks for the new maximum, even when cars were asked for', () => {
  const profile: BuyerProfile = {
    shopping: true,
    body_type: 'Sedan',
    max_budget_inr: 700_000,
    budget_review: true,
  };
  const discovery = evaluateDiscovery(profile, INVENTORY, {wantsNow: true});
  assert.equal(discovery.ready, false);
  assert.equal(discovery.next?.slot, 'budget');
  assert.equal(discovery.next?.question, "What's your new maximum budget?");
  const labels = discovery.next!.options.map((option) => option.label);
  assert.equal(labels.at(-1), 'Keep ₹7 Lakh');
  assert.ok(
    labels.slice(0, -1).every((label) => /^Up to ₹\d+ Lakh$/.test(label)),
    labels.join(),
  );
});

test('nothing matches → data-driven "what would you change?" options; never relaxed silently', () => {
  const strict: BuyerProfile = {
    shopping: true,
    body_type: 'Sedan',
    fuel: ['Diesel'],
    transmission: 'Automatic',
    max_budget_inr: 1_000_000,
  };
  const discovery = evaluateDiscovery(strict, INVENTORY);
  assert.equal(discovery.status, 'no_match');
  assert.equal(discovery.next?.slot, 'relax');
  assert.deepEqual(
    discovery.next?.options.map((option) => [option.label, option.value]),
    [
      ['Other fuel types', 'fuel'],
      ['Either transmission', 'transmission'],
      ['Keep my requirements', 'keep'],
    ],
  );
  // Only one change helps: "Start a new search" keeps the choice at three.
  const tighter = evaluateDiscovery({...strict, max_budget_inr: 900_000}, INVENTORY);
  assert.deepEqual(
    tighter.next?.options.map((option) => option.value),
    ['transmission', 'keep', 'reset'],
  );
  const reset = applySelection({...strict, usage: 'city'}, {slot: 'relax', value: 'reset'});
  assert.deepEqual(reset, {shopping: true, usage: 'city'});
});

test('questions are never repeated: answered, "no preference", or asked twice → not asked', () => {
  const matches = INVENTORY.filter((row) => row.body_type === 'Sedan');
  const base: BuyerProfile = {shopping: true, body_type: 'Sedan', max_budget_inr: 1_000_000};
  assert.deepEqual(missingSlots(base, matches), ['usage', 'fuel', 'mileage']);
  assert.deepEqual(missingSlots({...base, usage: 'highway', fuel: 'any'}, matches), ['mileage']);
  assert.deepEqual(missingSlots({...base, asked: {usage: 2}}, matches), ['fuel', 'mileage']);
  // City use: transmission matters; family: seats matter (only when the cars differ).
  assert.ok(missingSlots({...base, usage: 'city'}, matches).includes('transmission'));
  assert.ok(!missingSlots({...base, family: true}, matches).includes('seats'), 'all have 5 seats');
  assert.ok(missingSlots({shopping: true, family: true}, INVENTORY).includes('seats'));
});

test('quick replies come from the cars that fit, with mileage in the right unit', () => {
  const sedans: BuyerProfile = {shopping: true, body_type: 'Sedan', max_budget_inr: 1_000_000};
  assert.deepEqual(
    quickReplies('fuel', sedans, INVENTORY).map((option) => option.label),
    ['Petrol', 'CNG', 'Diesel', 'No preference'],
  );
  const petrol = quickReplies('mileage', {...sedans, fuel: ['Petrol']}, INVENTORY);
  assert.equal(petrol[0].label, 'High mileage is essential (18+ kmpl)');
  assert.equal(petrol[0].value, 'high:18');
  const cng: BuyerProfile = {shopping: true, fuel: ['CNG'], max_budget_inr: 1_000_000};
  const cngCars = [...INVENTORY, car('WAGONR', {fuel_type: 'CNG', mileage_kmpl: 34})];
  assert.match(quickReplies('mileage', cng, cngCars)[0].label, /km\/kg\)$/);
  // Mixed fuels: no number (kmpl and km/kg can't be compared).
  assert.equal(quickReplies('mileage', sedans, INVENTORY)[0].label, 'High mileage is essential');
  assert.deepEqual(
    quickReplies('seats', {shopping: true}, INVENTORY).map((option) => option.label),
    ['5 seats are enough', '7 seats needed', 'No preference'],
  );
  for (const slot of ['usage', 'fuel', 'mileage', 'transmission', 'body_type', 'budget'] as const) {
    const count = quickReplies(slot, sedans, INVENTORY).length;
    assert.ok(count >= 3 && count <= 4, `${slot}: ${count} options`);
  }
});

test('the reply always ends with the question its buttons answer', () => {
  const next = {slot: 'usage' as const, question: 'How will you mostly use the car?', options: []};
  assert.equal(withQuestion('Got it.', next), 'Got it.\n\nHow will you mostly use the car?');
  assert.equal(
    withQuestion('Got it. Mostly city driving, or highway trips?', next),
    'Got it. Mostly city driving, or highway trips?',
  );
  assert.equal(
    withQuestion('Got it. Do you prefer diesel?', next),
    'Got it. How will you mostly use the car?',
  );
  const asked = recordQuestion(recordQuestion({}, 'usage'), 'usage');
  assert.deepEqual(asked, {last_question: 'usage', asked: {usage: 2}});
  assert.equal(recordQuestion(asked, undefined).last_question, undefined);
});

// --- A whole turn ----------------------------------------------------------------

const vector = () => Array.from({length: EMBEDDING_DIMENSIONS}, (_, i) => (i === 0 ? 1 : 0));
const toolCall = (id: string, name: string, args: unknown): ToolCall => ({
  id,
  type: 'function',
  function: {name, arguments: JSON.stringify(args)},
});

const has = (value: string | null, needle?: string) =>
  !needle || (value ?? '').toLowerCase().includes(needle.toLowerCase());

const filterCars = (filters: CarFilters) =>
  INVENTORY.filter(
    (row) =>
      has(row.body_type, filters.body_type) &&
      has(row.fuel_type, filters.fuel_type) &&
      has(row.transmission, filters.transmission) &&
      has(row.color, filters.color) &&
      has(row.model, filters.model) &&
      (filters.max_price_inr === undefined || (row.price_inr ?? 0) <= filters.max_price_inr) &&
      (!filters.stock_status || row.stock_status === filters.stock_status),
  );

/** The store filters like the SQL does (ILIKE contains, price ceiling, status). */
function memoryStore() {
  const searches: {filters: CarFilters; limit: number}[] = [];
  const store: RetrievalStore = {
    keywordSearchCars: async (filters, limit) => {
      if (limit < 100) searches.push({filters, limit});
      return filterCars(filters).slice(0, limit);
    },
    matchCars: async (_query, _embedding, filters, limit) => {
      searches.push({filters, limit});
      return filterCars(filters).slice(0, limit);
    },
    matchPolicyChunks: async () => [],
  };
  return {store, searches};
}

function scripted(responses: CompletionResult[]) {
  const requests: CompletionRequest[] = [];
  return {
    requests,
    complete: async (request: CompletionRequest) => {
      requests.push(request);
      return responses.shift() ?? {content: '{"lead_text": "Okay."}', toolCalls: []};
    },
  };
}

const answer = (body: Record<string, unknown>): CompletionResult => ({
  content: JSON.stringify(body),
  toolCalls: [],
});

function deps(model: ReturnType<typeof scripted>, update: ProfileUpdate | null = null) {
  const {store, searches} = memoryStore();
  const extracted: unknown[] = [];
  const chatDeps: ChatDeps = {
    complete: model.complete,
    embed: async () => vector(),
    store,
    extractProfile: async (input) => {
      extracted.push(input);
      return update;
    },
  };
  return {chatDeps, searches, extracted};
}

test('incomplete discovery: the model cannot show cards, and the buttons come with one question', async () => {
  const model = scripted([
    {content: null, toolCalls: [toolCall('c1', 'search_cars', {body_type: 'Sedan'})]},
    answer({lead_text: 'Here are some sedans:', cars: ['VERNA', 'AMAZE'], follow_up: ''}),
  ]);
  const {chatDeps} = deps(model, {
    intent: 'shopping',
    body_type: 'Sedan',
    max_budget_inr: 1_000_000,
  });
  const response = await answerChat({message: 'I want a sedan under ₹10 lakh'}, chatDeps);
  assert.deepEqual(response.cars, [], 'cards withheld by the gate');
  assert.equal(response.discovery?.status, 'gathering');
  assert.equal(response.discovery?.next_question, 'usage');
  assert.equal(response.quick_replies.length, 4);
  assert.match(response.reply, /How will you mostly use the car\?$/);
  assert.equal(response.buyer_profile.last_question, 'usage');
  assert.deepEqual(response.buyer_profile.asked, {usage: 1});
  // The model is told the gate's decision after the customer's message.
  const note = String(
    model.requests[0].messages.find((m) => String(m.content).startsWith('DISCOVERY STATUS'))
      ?.content,
  );
  assert.match(note, /DISCOVERY STATUS/);
  assert.match(note, /Recommendations: NOT YET/);
  assert.match(note, /Daily city commuting \| City and highway driving/);
});

test('browsing searches always carry the hard requirements, whatever filters the model sends', async () => {
  const flexibleProfile = {
    ...PINK_SEDAN,
    usage: 'mixed',
    fuel: ['Petrol'],
    mileage_priority: 'any',
  };
  const model = scripted([
    {
      content: null,
      toolCalls: [
        // The model "relaxes" by dropping colour and raising the budget.
        toolCall('c1', 'search_cars', {body_type: 'Sedan', max_price_inr: 1_500_000}),
      ],
    },
    answer({lead_text: 'Here:', cars: ['SLAVIA', 'VERNA']}),
  ]);
  const {chatDeps, searches} = deps(model, {intent: 'shopping', wants_cars_now: true});
  const response = await answerChat(
    {message: 'show me what you have', buyer_profile: flexibleProfile},
    chatDeps,
  );
  assert.deepEqual(searches[0].filters, {
    body_type: 'Sedan',
    max_price_inr: 1_000_000,
    color: 'pink',
    fuel_type: 'Petrol',
    stock_status: 'available',
  });
  assert.deepEqual(response.cars, [], 'no pink petrol sedan within budget: nothing shown');
  assert.equal(response.discovery?.status, 'color_unavailable');
});

test('a quick-reply tap is applied without the extraction call and kept in the profile', async () => {
  const model = scripted([answer({lead_text: 'Noted. How will you mostly use the car?'})]);
  const {chatDeps, extracted} = deps(model);
  const response = await answerChat(
    {
      message: 'Other colours are fine',
      history: [
        {role: 'user', content: 'My budget is around ₹10 lakh and I want a pink sedan.'},
        {
          role: 'assistant',
          content: "We don't have a pink sedan. Would you consider other colours?",
        },
      ],
      buyer_profile: {...PINK_SEDAN, last_question: 'color_flex', asked: {color_flex: 1}},
      selection: {slot: 'color_flex', value: 'any'},
    },
    chatDeps,
  );
  assert.equal(extracted.length, 0);
  assert.equal(response.buyer_profile.color_flex, 'any');
  assert.equal(response.buyer_profile.max_budget_inr, 1_000_000);
  assert.equal(response.buyer_profile.body_type, 'Sedan');
  assert.deepEqual(response.cars, []);
  assert.equal(response.quick_replies[0].slot, 'usage');
  // The tapped label reaches the model as the customer's message.
  const sent = model.requests[0].messages;
  assert.equal(sent.at(-2)!.content, 'Other colours are fine');
});

test('once the needs are understood, a turn that changes them must search, and fitting cards are shown', async () => {
  const ready: BuyerProfile = {
    shopping: true,
    body_type: 'Sedan',
    max_budget_inr: 1_000_000,
    usage: 'highway',
    fuel: ['Petrol'],
  };
  const model = scripted([
    {
      content: null,
      toolCalls: [toolCall('c1', 'search_cars', {semantic_query: 'highway comfort'})],
    },
    answer({lead_text: 'Two good fits:', cars: ['VERNA', 'CIAZ', 'DZIRE']}),
  ]);
  const {chatDeps} = deps(model, {intent: 'shopping', mileage_priority: 'balanced'});
  const response = await answerChat(
    {message: 'Balanced mileage and performance', buyer_profile: ready},
    chatDeps,
  );
  assert.deepEqual(model.requests[0].toolChoice, {
    type: 'function',
    function: {name: 'search_cars'},
  });
  assert.deepEqual(
    response.cars.map((row) => row.id),
    ['VERNA', 'CIAZ'],
    'the CNG Dzire was never returned by the constrained search',
  );
  assert.equal(response.discovery?.status, 'ready');
  assert.deepEqual(response.quick_replies, []);
});

test('outside a buying conversation nothing changes: no gate, no buttons', async () => {
  const model = scripted([answer({lead_text: "I'm Rizz, Tricity AutoHub's AI advisor."})]);
  const {chatDeps, searches} = deps(model, {intent: 'general'});
  const response = await answerChat({message: 'Who are you?'}, chatDeps);
  assert.equal(response.discovery, null);
  assert.deepEqual(response.quick_replies, []);
  assert.deepEqual(searches, []);
  assert.equal(model.requests[0].messages.length, 3, 'no discovery note');
});

test('booking a test drive still shows that car while discovery is open', async () => {
  const model = scripted([
    {content: null, toolCalls: [toolCall('c1', 'search_cars', {make: 'Maker', model: 'NEXON'})]},
    answer({
      lead_text: 'Tap "Book Test Drive" on its card.',
      cars: ['NEXON'],
      booking_action: {type: 'book', car_id: 'NEXON'},
    }),
  ]);
  const {chatDeps} = deps(model, {intent: 'booking'});
  const response = await answerChat(
    {message: 'Can I test drive the Nexon?', buyer_profile: PINK_SEDAN},
    chatDeps,
  );
  assert.deepEqual(
    response.cars.map((row) => row.id),
    ['NEXON'],
  );
  assert.deepEqual(response.quick_replies, [], 'no discovery question on a booking turn');
});

test('reading the message: one retry, and a plain yes to the colour question is never lost', async () => {
  const model = scripted([answer({lead_text: 'Great. How will you mostly use the car?'})]);
  const {chatDeps} = deps(model);
  let calls = 0;
  chatDeps.extractProfile = async () => {
    calls += 1;
    if (calls === 1) throw new Error('timeout');
    return {intent: 'shopping'}; // read, but nothing about colour
  };
  const asked = {
    ...PINK_SEDAN,
    fuel: ['Diesel'],
    last_question: 'color_flex',
    asked: {color_flex: 1},
  };
  const response = await answerChat(
    {message: "Yes, I'm flexible.", buyer_profile: asked},
    chatDeps,
  );
  assert.equal(calls, 2);
  assert.equal(response.buyer_profile.color_flex, 'any');
  assert.deepEqual(response.buyer_profile.fuel, ['Diesel'], 'fuel untouched');
  assert.equal(response.buyer_profile.max_budget_inr, 1_000_000, 'budget untouched');

  for (const message of ['No, only pink.', 'Yes but only pink']) {
    const keep = await answerChat({message, buyer_profile: asked}, deps(scripted([]), {}).chatDeps);
    assert.equal(keep.buyer_profile.color_flex, 'strict', message);
  }
});
