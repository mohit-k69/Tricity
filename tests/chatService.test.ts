import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  buildChatBody,
  chatHeaders,
  createChatService,
  FALLBACK_CARS_INTRO,
  MAX_HISTORY_TURNS,
  parseChatResponse,
  recentHistory,
  shownCarsNote,
  toHistory,
  type ChatServiceOptions,
} from '../src/services/chatService.ts';
import type {Car} from '../src/types/car.ts';
import {ChatError, type ChatMessage, type ChatTurn} from '../src/types/chat.ts';

const ENDPOINT = 'https://demo.supabase.co/functions/v1/chat';
const KEY = 'sb_publishable_demo';

const liveCar = (id: string, extra: Partial<Car> = {}): Car => ({
  id,
  make: 'Hyundai',
  model: 'Creta',
  variant: 'SX',
  year: 2023,
  price_inr: 1452000,
  fuel_type: 'Petrol',
  transmission: 'Automatic',
  body_type: 'SUV',
  seating_capacity: 5,
  mileage_kmpl: 17,
  ev_range_km: null,
  city: 'Mohali',
  sector_location: 'Sector 70',
  stock_status: 'available',
  color: 'White',
  summary_description: null,
  image_url: null,
  created_at: '2026-11-01T00:00:00Z',
  ...extra,
});

/** A fake fetch that records the request and answers with `respond()`. */
function fakeFetch(respond: () => Response | Promise<Response>) {
  const requests: {url: string; init: RequestInit}[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    requests.push({url, init});
    return respond();
  }) as unknown as typeof fetch;
  return {fetchImpl, requests};
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});

const service = (options: Partial<ChatServiceOptions> & Pick<ChatServiceOptions, 'fetchImpl'>) =>
  createChatService({
    endpoint: ENDPOINT,
    publishableKey: KEY,
    getAccessToken: async () => null,
    ...options,
  });

test('headers: always apikey + JSON; Bearer is the user token, else the publishable key', () => {
  assert.deepEqual(chatHeaders(KEY, 'user-jwt'), {
    'Content-Type': 'application/json',
    apikey: KEY,
    Authorization: 'Bearer user-jwt',
  });
  assert.equal(chatHeaders(KEY, null).Authorization, `Bearer ${KEY}`);
  assert.equal(chatHeaders(KEY, '').Authorization, `Bearer ${KEY}`);
});

test('history: only the last turns, failed replies left out', () => {
  const turns: ChatTurn[] = Array.from({length: 20}, (_, i) => ({
    role: i % 2 ? 'assistant' : 'user',
    content: `turn ${i}`,
  }));
  const recent = recentHistory(turns);
  assert.equal(MAX_HISTORY_TURNS, 16);
  assert.equal(recent.length, 16);
  assert.equal(recent[0].content, 'turn 4');
  assert.equal(recent.at(-1)!.content, 'turn 19');

  const messages: ChatMessage[] = [
    {id: '1', role: 'user', text: 'SUVs?'},
    {id: '2', role: 'assistant', text: 'Here are SUVs', cars: [], citations: []},
    {id: '3', role: 'user', text: 'EVs?'},
    {id: '4', role: 'error', text: 'Failed', question: 'EVs?'},
  ];
  assert.deepEqual(toHistory(messages), [
    {role: 'user', content: 'SUVs?'},
    {role: 'assistant', content: 'Here are SUVs'},
    {role: 'user', content: 'EVs?'},
  ]);
});

test('history: assistant turns note which cars were shown, so Rizz can refer back to them', () => {
  const shown: ChatMessage = {
    id: '2',
    role: 'assistant',
    text: 'Two good fits:',
    cars: [
      liveCar('A'),
      liveCar('B', {model: 'Venue', city: 'Panchkula', stock_status: 'reserved'}),
    ],
    citations: [],
  };
  const [turn] = toHistory([shown]);
  assert.equal(
    turn.content,
    'Two good fits:\n\n[Cars shown: 2023 Hyundai Creta SX (Mohali, available, id A); 2023 Hyundai Venue SX (Panchkula, reserved, id B)]',
  );
  // The note survives the per-turn size limit even after a very long reply.
  const [long] = recentHistory(toHistory([{...shown, text: 'x'.repeat(5000)}]));
  assert.ok(long.content.length <= 2000);
  assert.match(long.content, /\[Cars shown: .*id B\)\]$/);
  assert.equal(shownCarsNote([]), '');
});

test('body: the question plus recent history', () => {
  const body = buildChatBody('  Any EVs?  ', [
    {role: 'user', content: 'Hi'},
    {role: 'assistant', content: 'Hello!'},
  ]);
  assert.equal(body.message, 'Any EVs?');
  assert.deepEqual(body.history, [
    {role: 'user', content: 'Hi'},
    {role: 'assistant', content: 'Hello!'},
  ]);
  assert.deepEqual(body.messages.at(-1), {role: 'user', content: 'Any EVs?'});
});

test('sends a POST to the Edge Function with the signed-in token and history', async () => {
  const {fetchImpl, requests} = fakeFetch(() => json({reply: 'Sure!'}));
  const reply = await service({fetchImpl, getAccessToken: async () => 'user-jwt'}).sendMessage(
    'Show SUVs',
    [{role: 'user', content: 'Hi'}],
  );
  assert.equal(reply.text, 'Sure!');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, ENDPOINT);
  assert.equal(requests[0].init.method, 'POST');
  const headers = requests[0].init.headers as Record<string, string>;
  assert.equal(headers.Authorization, 'Bearer user-jwt');
  assert.equal(headers.apikey, KEY);
  assert.equal(JSON.parse(requests[0].init.body as string).message, 'Show SUVs');
});

test('parses the common reply / citation / car field names', () => {
  const parsed = parseChatResponse({
    answer: 'Our return policy is 7 days.',
    sources: [
      'Return policy',
      {title: 'Warranty', url: 'https://example.com/warranty', snippet: '1 year'},
      {policy_name: 'Return policy'},
      {url: 'javascript:alert(1)', title: 'Bad link'},
      42,
    ],
    recommended_cars: [
      {car_id: 'CAR-001', make: 'Tata', model: 'Nexon', price_inr: '900000', fuel_type: 'ev'},
      'CAR-002',
      {nope: true},
    ],
  });
  assert.equal(parsed.text, 'Our return policy is 7 days.');
  assert.deepEqual(parsed.citations, [
    {title: 'Return policy'},
    {title: 'Warranty', url: 'https://example.com/warranty', snippet: '1 year'},
    {title: 'Bad link'},
  ]);
  assert.deepEqual(
    parsed.cars.map((car) => car.id),
    ['CAR-001', 'CAR-002'],
  );
  assert.equal(parsed.cars[0].price_inr, 900000);
  assert.equal(parsed.cars[0].fuel_type, 'EV');

  assert.equal(parseChatResponse({message: {role: 'assistant', content: 'Hi'}}).text, 'Hi');
  assert.equal(parseChatResponse({data: {reply: 'Nested'}}).text, 'Nested');
  assert.equal(parseChatResponse('Plain text').text, 'Plain text');
});

test('structured replies: lead_text / intro above the cars, follow_up / reply below', () => {
  // lead_text + reply: the reply is the follow-up.
  const leadAndReply = parseChatResponse({
    lead_text: "We don't have a black SUV under ₹20 lakh right now, but here are our options:",
    reply: 'Would you be open to other colours?',
    car_ids: ['CAR-001'],
  });
  assert.equal(
    leadAndReply.intro,
    "We don't have a black SUV under ₹20 lakh right now, but here are our options:",
  );
  assert.equal(leadAndReply.followUp, 'Would you be open to other colours?');
  assert.equal(
    leadAndReply.text,
    "We don't have a black SUV under ₹20 lakh right now, but here are our options:\n\nWould you be open to other colours?",
  );
  assert.deepEqual(
    leadAndReply.cars.map((car) => car.id),
    ['CAR-001'],
  );

  // intro + full reply that repeats it + follow_up: no duplication.
  const all = parseChatResponse({
    intro: 'Here are the closest matches for you:',
    reply: 'Here are the closest matches for you: the Creta is roomier.',
    follow_up: 'Shall I book a test drive?',
  });
  assert.equal(all.intro, 'Here are the closest matches for you:');
  assert.equal(all.followUp, 'the Creta is roomier.\n\nShall I book a test drive?');

  // follow_up without an opener is appended to the single reply text.
  const noIntro = parseChatResponse({reply: 'Two picks.', follow_up: 'Petrol or diesel?'});
  assert.equal(noIntro.text, 'Two picks.\n\nPetrol or diesel?');
  assert.equal(noIntro.intro, undefined);

  // Old single-string replies are unchanged.
  assert.deepEqual(parseChatResponse({reply: 'Hi'}), {text: 'Hi', citations: [], cars: []});
});

test('cars with no words get a short opener', async () => {
  const {fetchImpl} = fakeFetch(() => json({cars: [{id: 'A'}]}));
  const reply = await service({
    fetchImpl,
    lookupCars: async () => new Map([['A', liveCar('A')]]),
  }).sendMessage('picks?', []);
  assert.equal(reply.text, FALLBACK_CARS_INTRO);
});

test('recommended cars come from the live inventory, in the backend order', async () => {
  const {fetchImpl} = fakeFetch(() =>
    json({reply: 'Two picks', cars: [{id: 'B'}, {id: 'A'}, {id: 'GONE'}]}),
  );
  const lookups: string[][] = [];
  const reply = await service({
    fetchImpl,
    lookupCars: async (ids) => {
      lookups.push([...ids]);
      return new Map([
        ['A', liveCar('A')],
        ['B', liveCar('B', {stock_status: 'sold'})],
      ]);
    },
  }).sendMessage('picks?', []);
  assert.deepEqual(lookups, [['B', 'A', 'GONE']]);
  assert.deepEqual(
    reply.cars.map((car) => [car.id, car.stock_status]),
    [
      ['B', 'sold'],
      ['A', 'available'],
    ],
  );
});

test('when the inventory lookup fails, complete backend cars are still shown', async () => {
  const {fetchImpl} = fakeFetch(() =>
    json({
      reply: 'Picks',
      cars: [{id: 'A', make: 'Kia', model: 'Seltos', price_inr: 1200000}, {id: 'B'}],
    }),
  );
  const reply = await service({
    fetchImpl,
    lookupCars: async () => {
      throw new Error('offline');
    },
  }).sendMessage('picks?', []);
  assert.deepEqual(
    reply.cars.map((car) => car.id),
    ['A'],
  );
});

test('failures become friendly ChatErrors', async () => {
  const cases: [() => Response | Promise<Response>, string][] = [
    [() => json({error: 'boom'}, 500), 'server'],
    [() => json({}, 429), 'rate-limit'],
    [() => json({}, 401), 'unauthorized'],
    [() => json({reply: ''}), 'empty'],
    [() => Promise.reject(new TypeError('Failed to fetch')), 'network'],
  ];
  for (const [respond, kind] of cases) {
    const {fetchImpl} = fakeFetch(respond);
    await assert.rejects(service({fetchImpl}).sendMessage('hi', []), (error: unknown) => {
      assert.ok(error instanceof ChatError);
      assert.equal(error.kind, kind);
      assert.ok(!/boom/.test(error.message));
      return true;
    });
  }
});

test('a reply that takes too long times out', async () => {
  const fetchImpl = ((_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      init.signal!.addEventListener('abort', () =>
        reject(new DOMException('Aborted', 'AbortError')),
      );
    })) as unknown as typeof fetch;
  await assert.rejects(
    service({fetchImpl, timeoutMs: 10}).sendMessage('hi', []),
    (error: unknown) => error instanceof ChatError && error.kind === 'timeout',
  );
});

// --- Booking intents ----------------------------------------------------------
test('booking_action becomes a booking intent; malformed fields are dropped', () => {
  const parsed = parseChatResponse({
    lead_text: 'Sure, let me pull up your test drives.',
    cars: [],
    booking_action: {
      type: 'reschedule',
      booking_hint: 'Creta',
      preferred_date: '2026-12-12',
      showroom_city: 'mohali',
      car_id: 'ignored-for-reschedule',
    },
  });
  assert.deepEqual(parsed.bookingIntent, {
    type: 'reschedule',
    bookingHint: 'Creta',
    preferredDate: '2026-12-12',
    showroomCity: 'Mohali',
  });
  assert.deepEqual(
    parseChatResponse({reply: 'x', booking_action: {type: 'cancel', preferred_date: '12/12'}})
      .bookingIntent,
    {type: 'cancel'},
  );
  assert.deepEqual(
    parseChatResponse({reply: 'x', booking_action: {type: 'book', car_id: 'A'}}).bookingIntent,
    {type: 'book', carId: 'A'},
  );
  for (const booking_action of [null, {type: 'book'}, {type: 'drop_table'}, 'view']) {
    assert.equal(parseChatResponse({reply: 'x', booking_action}).bookingIntent, undefined);
  }
});

test('history: a booking panel is sent only as a short note, never with booking or sign-in details', () => {
  const messages: ChatMessage[] = [
    {id: 'u', role: 'user', text: 'I want to reschedule my test drive'},
    {
      id: 'a',
      role: 'assistant',
      text: 'Sure, let me pull up your test drives.',
      cars: [],
      citations: [],
    },
    {
      id: 'p',
      role: 'booking',
      intent: {type: 'reschedule', bookingHint: 'Creta'},
      selectedBookingId: 'b-1',
      status: 'open',
    },
  ];
  assert.deepEqual(toHistory(messages), [
    {role: 'user', content: 'I want to reschedule my test drive'},
    {role: 'assistant', content: 'Sure, let me pull up your test drives.'},
    {role: 'assistant', content: '[Booking panel shown: reschedule]'},
  ]);
  assert.ok(!JSON.stringify(toHistory(messages)).includes('b-1'));
});

// --- Quick replies and the buyer profile ----------------------------------------

test('a tapped quick reply is sent as the message, with its selection and the latest profile', async () => {
  const {fetchImpl, requests} = fakeFetch(() =>
    json({
      reply: 'How will you mostly use the car?',
      quick_replies: [
        {label: 'Daily city commuting', slot: 'usage', value: 'city'},
        {label: 'City and highway driving', slot: 'usage', value: 'mixed'},
        {label: 'Frequent highway trips', slot: 'usage', value: 'highway'},
        {label: 'Mostly family use', slot: 'usage', value: 'family'},
        {label: 'A fifth one', slot: 'usage', value: 'x'},
        {label: 'Missing a value', slot: 'usage'},
      ],
      buyer_profile: {shopping: true, color: 'pink', color_flex: 'any'},
    }),
  );
  const history: ChatTurn[] = [
    {role: 'user', content: 'My budget is around ₹10 lakh and I want a pink sedan.'},
    {role: 'assistant', content: 'Would you consider other colours?'},
  ];
  const reply = await service({fetchImpl}).sendMessage('Other colours are fine', history, {
    buyerProfile: {shopping: true, color: 'pink', color_flex: 'strict'},
    selection: {slot: 'color_flex', value: 'any'},
  });
  const body = JSON.parse(String(requests[0].init.body));
  assert.equal(body.message, 'Other colours are fine');
  assert.deepEqual(body.history, history);
  assert.deepEqual(body.selection, {slot: 'color_flex', value: 'any'});
  assert.deepEqual(body.buyer_profile, {shopping: true, color: 'pink', color_flex: 'strict'});
  // At most four well-formed buttons; the new profile is kept for the next message.
  assert.deepEqual(
    reply.quickReplies?.map((option) => option.label),
    [
      'Daily city commuting',
      'City and highway driving',
      'Frequent highway trips',
      'Mostly family use',
    ],
  );
  assert.deepEqual(reply.buyerProfile, {shopping: true, color: 'pink', color_flex: 'any'});
});

test('without quick replies or a profile the request and reply are as before', () => {
  assert.deepEqual(Object.keys(buildChatBody('Hi', [])), ['message', 'history', 'messages']);
  const parsed = parseChatResponse({reply: 'Hi', quick_replies: [], buyer_profile: null});
  assert.deepEqual(parsed, {text: 'Hi', citations: [], cars: []});
});
