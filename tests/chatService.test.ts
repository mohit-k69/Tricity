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
  resolveBookingAction,
  toBookingAction,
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

test('body: a spoken question is flagged so the reply is short enough to read aloud', () => {
  assert.equal(buildChatBody('Any EVs?', [], {voice: true}).voice, true);
  assert.equal('voice' in buildChatBody('Any EVs?', []), false);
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

test('booking_action: only well-formed fields are kept', () => {
  assert.deepEqual(
    toBookingAction({
      type: 'book',
      car_id: 'CAR-001',
      preferred_date: '2026-12-20',
      showroom_city: 'mohali',
      booking_hint: 'x'.repeat(100),
    }),
    {
      type: 'book',
      carId: 'CAR-001',
      preferredDate: '2026-12-20',
      showroomCity: 'Mohali',
      bookingHint: 'x'.repeat(80),
    },
  );
  assert.equal(toBookingAction({type: 'book'}), undefined, 'a booking needs a car');
  assert.equal(toBookingAction({type: 'delete_everything'}), undefined);
  assert.equal(toBookingAction(null), undefined);
  assert.deepEqual(
    toBookingAction({type: 'cancel', preferred_date: 'Friday', showroom_city: 'Delhi'}),
    {type: 'cancel'},
  );
  assert.deepEqual(toBookingAction({type: 'cancel', booking_id: 'td-1a2b3c4d'}), {
    type: 'cancel',
    bookingRef: 'TD-1A2B3C4D',
  });
  assert.deepEqual(
    parseChatResponse({reply: 'Sure', booking_action: {type: 'view'}}).bookingAction,
    {
      type: 'view',
    },
  );
});

test('a booking is only offered for a car that is available', async () => {
  const shown = [liveCar('A')];
  const lookups: string[][] = [];
  const lookupCars = async (ids: readonly string[]) => {
    lookups.push([...ids]);
    return new Map([
      ['B', liveCar('B')],
      ['SOLD', liveCar('SOLD', {stock_status: 'sold'})],
    ]);
  };
  const onScreen = await resolveBookingAction({type: 'book', carId: 'A'}, shown, lookupCars);
  assert.equal(onScreen?.car?.id, 'A');
  assert.deepEqual(lookups, [], 'a car on screen needs no lookup');
  const looked = await resolveBookingAction({type: 'book', carId: 'B'}, shown, lookupCars);
  assert.equal(looked?.car?.id, 'B');
  assert.equal(
    await resolveBookingAction({type: 'book', carId: 'SOLD'}, shown, lookupCars),
    undefined,
  );
  assert.equal(
    await resolveBookingAction({type: 'book', carId: 'NONE'}, shown, lookupCars),
    undefined,
  );
  assert.deepEqual(
    await resolveBookingAction({type: 'cancel', bookingHint: 'Amaze'}, [], undefined),
    {
      type: 'cancel',
      bookingHint: 'Amaze',
    },
  );
});

test('history tells Rizz which cars and booking panels were on screen', () => {
  const messages: ChatMessage[] = [
    {
      id: '1',
      role: 'assistant',
      text: 'Two picks',
      citations: [],
      cars: [liveCar('CAR-9', {year: 2025, make: 'Honda', model: 'Amaze'})],
      bookingAction: {type: 'view'},
    } as ChatMessage,
  ];
  assert.deepEqual(toHistory(messages), [
    {
      role: 'assistant',
      content:
        'Two picks\n\n[Cars shown: 2025 Honda Amaze (id CAR-9)]\n[Booking panel shown: view]',
    },
  ]);
});

test('a booking reply shows only the booking panel, never car cards', async () => {
  const {fetchImpl} = fakeFetch(() =>
    json({
      lead_text: 'Your form is below.',
      cars: [{id: 'A'}],
      booking_action: {type: 'book', car_id: 'A'},
    }),
  );
  const reply = await service({
    fetchImpl,
    lookupCars: async () => new Map([['A', liveCar('A')]]),
  }).sendMessage('book a test drive for it', []);
  assert.deepEqual(reply.cars, []);
  assert.equal(reply.bookingAction?.car?.id, 'A');
  assert.equal(reply.text, 'Your form is below.');
});

test('history carries the Booking ID from a confirmed booking', () => {
  const messages = [
    {
      id: '1',
      role: 'assistant',
      text: 'Form below.',
      citations: [],
      cars: [],
      bookingAction: {type: 'book'},
      bookingOutcome: 'Booking confirmed: Booking ID TD-1A2B3C4D, 2025 Honda Amaze',
    },
  ] as ChatMessage[];
  assert.match(toHistory(messages)[0].content, /\[Booking confirmed: Booking ID TD-1A2B3C4D/);
});
