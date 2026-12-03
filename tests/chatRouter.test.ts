import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {
  createRateLimitStore,
  createSupabaseStore,
  matchCarsArgs,
  type QueryBuilder,
  type SupabaseLike,
} from '../supabase/functions/chat/db.ts';
import {
  answerChat,
  BadRequestError,
  indiaDate,
  MAX_TOOL_ROUNDS,
  parseModelAnswer,
  resolveBookingAction,
  todayNote,
} from '../supabase/functions/chat/handler.ts';
import type {
  CompletionRequest,
  CompletionResult,
  ToolCall,
} from '../supabase/functions/chat/openrouter.ts';
import {createOpenRouter} from '../supabase/functions/chat/openrouter.ts';
import {SYSTEM_PROMPT} from '../supabase/functions/chat/prompt.ts';
import {
  bearerToken,
  clientIp,
  DEFAULT_RATE_LIMITS,
  hashIp,
  limitsFromEnv,
  looksLikeUserJwt,
  RateLimitError,
  rateLimitRules,
  verdictFrom,
} from '../supabase/functions/chat/rateLimit.ts';
import {
  carResultForModel,
  chooseCarSearchMode,
  EMBEDDING_DIMENSIONS,
  ilikeContains,
  normalizeCarSearchArgs,
  policyResultForModel,
  ROUTER_TOOLS,
  searchCars,
  searchPolicies,
  type CarFilters,
  type CarRow,
  type PolicyRow,
  type RetrievalStore,
} from '../supabase/functions/chat/router.ts';

const vector = () => Array.from({length: EMBEDDING_DIMENSIONS}, (_, i) => (i === 0 ? 1 : 0));

const car = (id: string, extra: Partial<CarRow> = {}): CarRow => ({
  id,
  make: 'Hyundai',
  model: 'Creta',
  variant: 'SX',
  year: 2022,
  price_inr: 1452000,
  fuel_type: 'Petrol',
  transmission: 'Automatic',
  body_type: 'SUV',
  seating_capacity: 5,
  mileage_kmpl: 17,
  ev_range_km: null,
  city: 'Mohali',
  sector_location: 'Phase 8B',
  stock_status: 'available',
  color: 'White',
  summary_description: null,
  image_url: null,
  ...extra,
});

const policy = (doc_name: string, section_header: string, content = 'Rule text.'): PolicyRow => ({
  id: null,
  doc_name,
  section_header,
  content,
  similarity: 0.82,
});

/** A store and embedder that record every call. */
function fakes({cars = [car('A')], policies = [] as PolicyRow[], embedFails = false} = {}) {
  const calls: {
    fn: string;
    filters?: CarFilters;
    limit: number;
    query?: string;
    embedded?: boolean;
  }[] = [];
  const embedded: string[] = [];
  const store: RetrievalStore = {
    keywordSearchCars: async (filters, limit) => {
      calls.push({fn: 'keyword', filters, limit});
      return cars;
    },
    matchCars: async (query, embedding, filters, limit) => {
      assert.equal(embedding.length, EMBEDDING_DIMENSIONS);
      calls.push({fn: 'match_cars_hybrid', query, filters, limit});
      return cars.map((row) => ({...row, similarity: 0.91}));
    },
    matchPolicyChunks: async (query, embedding, limit) => {
      if (embedding) assert.equal(embedding.length, EMBEDDING_DIMENSIONS);
      calls.push({fn: 'match_policy_chunks_hybrid', query, embedded: embedding !== null, limit});
      return policies.slice(0, limit);
    },
  };
  const embed = async (text: string) => {
    embedded.push(text);
    if (embedFails) throw new Error('OpenRouter down');
    return vector();
  };
  return {store, embed, calls, embedded};
}

// --- Tool definitions -------------------------------------------------------

test('router exposes search_cars (semantic_query + filters) and search_policies (query)', () => {
  const [cars, policies] = ROUTER_TOOLS;
  assert.equal(cars.function.name, 'search_cars');
  assert.deepEqual(
    new Set(Object.keys(cars.function.parameters.properties)),
    new Set([
      'body_type',
      'city',
      'color',
      'fuel_type',
      'make',
      'max_price_inr',
      'model',
      'seating_capacity',
      'semantic_query',
      'stock_status',
      'transmission',
    ]),
  );
  assert.equal(policies.function.name, 'search_policies');
  assert.deepEqual(policies.function.parameters.required, ['query']);
});

// --- Argument cleaning ------------------------------------------------------

test('arguments: nulls and blanks dropped, price in lakh fixed, status checked', () => {
  assert.deepEqual(
    normalizeCarSearchArgs(
      JSON.stringify({
        semantic_query: '  ',
        make: null,
        body_type: ' SUV ',
        city: 'any',
        max_price_inr: 20,
        seating_capacity: '7',
        stock_status: 'Available',
      }),
    ),
    {
      filters: {
        body_type: 'SUV',
        max_price_inr: 2_000_000,
        seating_capacity: 7,
        stock_status: 'available',
      },
    },
  );
  assert.deepEqual(normalizeCarSearchArgs({max_price_inr: 1_500_000, stock_status: 'gone'}), {
    filters: {max_price_inr: 1_500_000},
  });
  assert.deepEqual(normalizeCarSearchArgs('not json'), {filters: {}});
});

test('ILIKE patterns match the buyer text literally', () => {
  assert.equal(ilikeContains('Creta'), '%Creta%');
  assert.equal(ilikeContains('50%_off\\'), '%50\\%\\_off\\\\%');
});

// --- Decision gate ----------------------------------------------------------

test('decision gate: no semantic_query → keyword; with it → semantic or hybrid', () => {
  assert.equal(chooseCarSearchMode({filters: {city: 'Mohali'}}), 'keyword');
  assert.equal(
    chooseCarSearchMode({semantic_query: 'smooth highway ride', filters: {}}),
    'semantic',
  );
  assert.equal(
    chooseCarSearchMode({semantic_query: 'smooth highway ride', filters: {body_type: 'SUV'}}),
    'hybrid',
  );
});

test('keyword mode skips the embedding API and queries cars directly (limit 5)', async () => {
  const deps = fakes();
  const result = await searchCars({fuel_type: 'Diesel', city: 'Mohali'}, deps);
  assert.equal(result.mode, 'keyword');
  assert.deepEqual(deps.embedded, []);
  assert.deepEqual(deps.calls, [
    {fn: 'keyword', filters: {fuel_type: 'Diesel', city: 'Mohali'}, limit: 5},
  ]);
});

test('hybrid mode embeds semantic_query and sends it with the filters to match_cars_hybrid', async () => {
  const deps = fakes();
  const result = await searchCars(
    {semantic_query: 'comfortable for Shimla drives', body_type: 'SUV', max_price_inr: 2_000_000},
    deps,
  );
  assert.equal(result.mode, 'hybrid');
  assert.deepEqual(deps.embedded, ['comfortable for Shimla drives']);
  assert.deepEqual(deps.calls, [
    {
      fn: 'match_cars_hybrid',
      query: 'comfortable for Shimla drives',
      filters: {body_type: 'SUV', max_price_inr: 2_000_000},
      limit: 5,
    },
  ]);
  assert.equal(result.cars[0].similarity, 0.91);
});

test('if embedding fails, car search falls back to keyword mode', async () => {
  const deps = fakes({embedFails: true});
  const result = await searchCars({semantic_query: 'quiet cabin', city: 'Panchkula'}, deps);
  assert.equal(result.mode, 'keyword');
  assert.equal(result.fallback, 'embedding_failed');
  assert.deepEqual(
    deps.calls.map((call) => call.fn),
    ['keyword'],
  );
});

test('policy search sends the question text and its embedding (hybrid), top 4 sections', async () => {
  const policies = ['A', 'B', 'C', 'D', 'E'].map((name) => policy(`${name} Policy`, 'Rules'));
  const deps = fakes({policies});
  const result = await searchPolicies({query: 'refund after RC transfer'}, deps);
  assert.equal(result.mode, 'hybrid');
  assert.deepEqual(deps.embedded, ['refund after RC transfer']);
  assert.deepEqual(deps.calls, [
    {fn: 'match_policy_chunks_hybrid', query: 'refund after RC transfer', embedded: true, limit: 4},
  ]);
  assert.equal(result.sections.length, 4);
});

test('if embedding fails, policy search still answers from full-text search', async () => {
  const deps = fakes({
    embedFails: true,
    policies: [{...policy('Return & Refund Policy', 'RC'), similarity: null}],
  });
  const result = await searchPolicies({query: 'refund after RC transfer'}, deps);
  assert.equal(result.mode, 'keyword');
  assert.equal(result.fallback, 'embedding_failed');
  assert.deepEqual(deps.calls, [
    {
      fn: 'match_policy_chunks_hybrid',
      query: 'refund after RC transfer',
      embedded: false,
      limit: 4,
    },
  ]);
  const seen = policyResultForModel(result);
  assert.match(String(seen.note), /matched the words of the question/);
  const [section] = seen.sections as Record<string, unknown>[];
  assert.ok(!('similarity' in section));
});

test('the model sees lakh prices, km/kg for CNG, and a no-match note that never raises the budget', () => {
  const seen = carResultForModel({
    mode: 'keyword',
    filters: {fuel_type: 'CNG'},
    cars: [car('E', {fuel_type: 'CNG', mileage_kmpl: 26.1, price_inr: 950000})],
  });
  const [first] = seen.cars as {price: string; efficiency: string}[];
  assert.equal(first.price, '₹9.50 Lakh');
  assert.equal(first.efficiency, '26.1 km/kg');
  const empty = carResultForModel({
    mode: 'keyword',
    filters: {color: 'Black'} as CarFilters,
    cars: [],
  });
  assert.match(String(empty.no_match), /never raise max_price_inr/);
});

// --- Supabase layer ---------------------------------------------------------

test('keyword SQL: ILIKE on text filters, exact seats/status, price ceiling, cheapest first', async () => {
  const steps: unknown[][] = [];
  const builder: QueryBuilder = {
    ilike: (...args) => (steps.push(['ilike', ...args]), builder),
    eq: (...args) => (steps.push(['eq', ...args]), builder),
    lte: (...args) => (steps.push(['lte', ...args]), builder),
    order: (...args) => (steps.push(['order', ...args]), builder),
    limit: (...args) => (steps.push(['limit', ...args]), builder),
    // A fake supabase-js builder, which is awaitable like the real one.
    // oxlint-disable-next-line unicorn/no-thenable
    then: (resolve) => Promise.resolve({data: [car('A')], error: null}).then(resolve),
  };
  const client: SupabaseLike = {
    from: (table) => ({
      select: (columns) => {
        steps.push(['from', table, columns.includes('embedding')]);
        return builder;
      },
    }),
    rpc: async () => ({data: [], error: null}),
  };
  const rows = await createSupabaseStore(client).keywordSearchCars(
    {
      make: 'Maruti',
      body_type: 'MPV',
      color: 'Grey',
      seating_capacity: 7,
      max_price_inr: 1_000_000,
      stock_status: 'available',
    },
    5,
  );
  assert.equal(rows.length, 1);
  assert.deepEqual(steps, [
    ['from', 'cars', false],
    ['ilike', 'make', '%Maruti%'],
    ['ilike', 'body_type', '%MPV%'],
    ['ilike', 'color', '%Grey%'],
    ['eq', 'seating_capacity', 7],
    ['lte', 'price_inr', 1_000_000],
    ['eq', 'stock_status', 'available'],
    ['order', 'price_inr', {ascending: true}],
    ['order', 'id', {ascending: true}],
    ['limit', 5],
  ]);
});

test('match_cars_hybrid RPC receives the query text and every filter (null when unused)', async () => {
  const rpcCalls: [string, Record<string, unknown>][] = [];
  const client = {
    from: () => {
      throw new Error('not used');
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push([fn, args]);
      return {data: [], error: null};
    },
  } as unknown as SupabaseLike;
  await createSupabaseStore(client).matchCars('quiet cabin', vector(), {city: 'Mohali'}, 5);
  const [[fn, args]] = rpcCalls;
  assert.equal(fn, 'match_cars_hybrid');
  assert.deepEqual(Object.keys(args), Object.keys(matchCarsArgs('', [], {}, 5)));
  assert.equal(args.query_text, 'quiet cabin');
  assert.equal(args.filter_city, 'Mohali');
  assert.equal(args.filter_make, null);
  assert.equal(args.match_count, 5);

  const failing = {
    rpc: async () => ({data: null, error: {message: 'function does not exist'}}),
  } as unknown as SupabaseLike;
  await assert.rejects(
    createSupabaseStore(failing).matchPolicyChunks('warranty', vector(), 4),
    /match_policy_chunks_hybrid failed/,
  );
});

// --- OpenRouter client ------------------------------------------------------

test('OpenRouter: chat model with tools, embedding model for vectors', async () => {
  const requests: {url: string; body: Record<string, unknown>}[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    requests.push({url, body});
    return new Response(
      JSON.stringify(
        url.endsWith('/embeddings')
          ? {data: [{embedding: vector()}]}
          : {
              choices: [
                {
                  message: {
                    content: null,
                    tool_calls: [
                      {
                        id: 't1',
                        type: 'function',
                        function: {name: 'search_cars', arguments: '{}'},
                      },
                    ],
                  },
                },
              ],
            },
      ),
    );
  }) as unknown as typeof fetch;
  const client = createOpenRouter({apiKey: 'k', fetchImpl});
  const completion = await client.complete({
    messages: [{role: 'user', content: 'hi'}],
    tools: ROUTER_TOOLS,
  });
  const embedding = await client.embed('quiet cabin');
  assert.equal(requests[0].body.model, 'openai/gpt-5.6-luna');
  assert.equal(requests[0].body.tool_choice, 'auto');
  assert.equal(requests[0].body.max_tokens, 2000);
  assert.equal(completion.toolCalls[0].function.name, 'search_cars');
  assert.equal(requests[1].body.model, 'openai/text-embedding-3-small');
  assert.equal(embedding.length, 1536);
});

// --- Full turn --------------------------------------------------------------

const toolCall = (id: string, name: string, args: unknown): ToolCall => ({
  id,
  type: 'function',
  function: {name, arguments: JSON.stringify(args)},
});

/** A scripted model: returns `script[n]` on the n-th call and records requests. */
function scriptedModel(script: CompletionResult[]) {
  const requests: CompletionRequest[] = [];
  const complete = async (request: CompletionRequest) => {
    requests.push({...request, messages: [...request.messages]});
    return script[Math.min(requests.length - 1, script.length - 1)];
  };
  return {complete, requests};
}

test('a turn: route to tools, then answer with only real cars and retrieved citations', async () => {
  const deps = fakes({
    cars: [car('A'), car('B', {model: 'Venue'})],
    policies: [
      policy('Test Drive Policy', 'Eligibility', 'Only available cars can be test driven.'),
    ],
  });
  const model = scriptedModel([
    {
      content: null,
      toolCalls: [
        toolCall('c1', 'search_cars', {
          semantic_query: 'family trips to Kasauli',
          body_type: 'SUV',
        }),
        toolCall('c2', 'search_policies', {query: 'test drive rules'}),
      ],
    },
    {
      content: JSON.stringify({
        lead_text: 'Here are the closest matches for you:',
        cars: ['B', 'A', 'MADE-UP'],
        follow_up: 'The Creta is roomier. Shall I book a drive?',
        citations: [
          {doc_name: 'Test Drive Policy', section_header: 'Eligibility'},
          {doc_name: 'Imaginary Policy', section_header: 'X'},
        ],
      }),
      toolCalls: [],
    },
  ]);
  const response = await answerChat(
    {
      message: 'SUV for family trips',
      history: [
        {role: 'user', content: 'hi'},
        {role: 'system', content: 'x'},
      ],
    },
    {...deps, complete: model.complete},
  );

  assert.deepEqual(
    response.cars.map((row) => row.id),
    ['B', 'A'],
  );
  assert.equal(response.lead_text, 'Here are the closest matches for you:');
  assert.equal(
    response.reply,
    'Here are the closest matches for you:\n\nThe Creta is roomier. Shall I book a drive?',
  );
  assert.deepEqual(response.citations, [
    {
      title: 'Test Drive Policy · Eligibility',
      doc_name: 'Test Drive Policy',
      section_header: 'Eligibility',
      snippet: 'Only available cars can be test driven.',
    },
  ]);
  assert.deepEqual(response.router, [
    {tool: 'search_cars', mode: 'hybrid', result_count: 2},
    {tool: 'search_policies', mode: 'hybrid', result_count: 1},
  ]);

  // First call: system prompt + today's date + allowed history + question, with tools.
  const first = model.requests[0];
  assert.equal(first.messages[0].content, SYSTEM_PROMPT);
  assert.deepEqual(
    first.messages.slice(1).map((m) => m.role),
    ['system', 'user', 'user'],
  );
  assert.ok(first.tools?.length);
  // Second call carries the tool results back to the model.
  const toolMessages = model.requests[1].messages.filter((m) => m.role === 'tool');
  assert.equal(toolMessages.length, 2);
});

test('the model must answer after the last tool round; a tool error is not fatal', async () => {
  const deps = fakes();
  deps.store.keywordSearchCars = async () => {
    throw new Error('db down');
  };
  const loop = toolCall('c', 'search_cars', {city: 'Mohali'});
  const model = scriptedModel([
    ...Array.from({length: MAX_TOOL_ROUNDS}, () => ({content: null, toolCalls: [loop]})),
    {
      content:
        '{"lead_text": "Search is down right now.", "cars": [], "follow_up": "Try again shortly?"}',
      toolCalls: [],
    },
  ]);
  const response = await answerChat(
    {message: 'cars in Mohali'},
    {...deps, complete: model.complete},
  );
  assert.equal(model.requests.length, MAX_TOOL_ROUNDS + 1);
  assert.equal(model.requests.at(-1)!.tools, undefined);
  assert.equal(response.lead_text, 'Search is down right now.');
  assert.ok(response.router.every((trace) => trace.error));
});

test('greetings answer without tools; plain text and bad requests are handled', async () => {
  const deps = fakes();
  const plain = scriptedModel([{content: 'Hi! I am Rizz.', toolCalls: []}]);
  const response = await answerChat({message: 'hello'}, {...deps, complete: plain.complete});
  assert.equal(response.reply, 'Hi! I am Rizz.');
  assert.deepEqual(response.cars, []);
  assert.deepEqual(deps.calls, []);

  await assert.rejects(
    answerChat({message: '  '}, {...deps, complete: plain.complete}),
    BadRequestError,
  );
  assert.deepEqual(parseModelAnswer('```json\n{"lead_text":"Hi","cars":[{"id":7}]}\n```').carIds, [
    '7',
  ]);
});

test('cards are only what the model chose: retrieved cars are never shown as a fallback', async () => {
  const answers = [
    '{"lead_text": "Mostly city driving, or regular highway trips?", "cars": [], "follow_up": ""}',
    '{"lead_text": "Yes, we have automatic SUVs in Mohali.", "follow_up": ""}',
    'Yes, we have a few automatics.',
    '{"lead_text": "Here it is:", "cars": ["FROM-AN-EARLIER-TURN", "A"], "follow_up": ""}',
  ];
  const expected = [[], [], [], ['A']];
  for (const [index, answer] of answers.entries()) {
    const deps = fakes({cars: [car('A'), car('B'), car('C')]});
    const model = scriptedModel([
      {content: null, toolCalls: [toolCall('c1', 'search_cars', {body_type: 'SUV'})]},
      {content: answer, toolCalls: []},
    ]);
    const response = await answerChat(
      {message: 'SUV under 15 lakh'},
      {...deps, complete: model.complete},
    );
    assert.deepEqual(
      response.cars.map((row) => row.id),
      expected[index],
      answer,
    );
    assert.equal(response.router[0].result_count, 3);
  }
});

test('at most 4 cards, and a reply without cars has no empty follow-up paragraph', async () => {
  const deps = fakes({cars: ['A', 'B', 'C', 'D', 'E'].map((id) => car(id))});
  const model = scriptedModel([
    {content: null, toolCalls: [toolCall('c1', 'search_cars', {})]},
    {content: '{"lead_text": "Good fits:", "cars": ["A", "B", "C", "D", "E"]}', toolCalls: []},
  ]);
  const shown = await answerChat({message: 'show me'}, {...deps, complete: model.complete});
  assert.equal(shown.cars.length, 4);

  const plain = scriptedModel([
    {
      content:
        '{"lead_text": "I\'m Rizz, Tricity AutoHub\'s AI advisor.", "cars": [], "follow_up": ""}',
      toolCalls: [],
    },
  ]);
  const answer = await answerChat(
    {message: 'Who are you?'},
    {...fakes(), complete: plain.complete},
  );
  assert.equal(answer.reply, "I'm Rizz, Tricity AutoHub's AI advisor.");
  assert.deepEqual(answer.cars, []);
});

test('history: up to 16 earlier messages reach the model, including the cars-shown notes', async () => {
  const model = scriptedModel([{content: '{"lead_text": "Noted."}', toolCalls: []}]);
  const history = Array.from({length: 20}, (_, i) => ({
    role: i % 2 ? 'assistant' : 'user',
    content:
      i === 19
        ? 'Two picks:\n\n[Cars shown: 2022 Hyundai Creta SX (Mohali, available, id A)]'
        : `turn ${i}`,
  }));
  await answerChat({message: 'I like the Creta', history}, {...fakes(), complete: model.complete});
  const sent = model.requests[0].messages;
  // System prompt, today's date, 16 history turns, the question.
  assert.equal(sent.length, 2 + 16 + 1);
  assert.equal(sent[2].content, 'turn 4');
  assert.match(String(sent[17].content), /\[Cars shown: .*id A\)\]/);
});

test('prompt: adaptive advice, no forced question, no budget stretching', () => {
  for (const rule of [
    'There is no fixed script and no sequence of stages',
    'A follow-up question is optional',
    'Ask at most one question per reply',
    'Never ask for something they have already told you',
    'Never recommend a car just because it is in stock',
    'Never suggest increasing the budget just because more expensive cars are available',
    'ask for their new maximum before you search again',
    "Don't push a test drive",
    'Keep "cars" as []',
    'tap "Book Test Drive"',
  ]) {
    assert.ok(SYSTEM_PROMPT.includes(rule), rule);
  }
  for (const upsell of [
    'raise the budget by',
    'slightly above ₹20 lakh?',
    'Acknowledge, Pivot, Ask',
  ]) {
    assert.ok(!SYSTEM_PROMPT.includes(upsell), upsell);
  }
});

// --- Production compatibility and abuse protection ------------------------

test("policy rows: production's chunk_text column is read as content", async () => {
  const client = {
    rpc: async () => ({
      data: [
        {
          id: 'P1',
          doc_name: 'Warranty Policy',
          section_header: 'Coverage',
          chunk_text: '6 months',
          similarity: 0.9,
        },
      ],
      error: null,
    }),
  } as unknown as SupabaseLike;
  const [row] = await createSupabaseStore(client).matchPolicyChunks('warranty', vector(), 4);
  assert.deepEqual(row, {
    id: 'P1',
    doc_name: 'Warranty Policy',
    section_header: 'Coverage',
    content: '6 months',
    similarity: 0.9,
  });
});

test('match_cars args are the new overload only (never the old filter_fuel / filter_seats names)', () => {
  const keys = Object.keys(matchCarsArgs('blue car', vector(), {color: 'Blue'}, 5));
  assert.ok(keys.includes('filter_color') && keys.includes('filter_fuel_type'));
  for (const old of ['filter_fuel', 'filter_seats', 'filter_max_price', 'filter_status']) {
    assert.ok(!keys.includes(old), old);
  }
});

test('rate limits: caller rules first, global cap last; limits configurable by secret', () => {
  const rules = rateLimitRules('ip:abc', DEFAULT_RATE_LIMITS);
  assert.deepEqual(
    rules.map((rule) => [rule.key, rule.window_seconds, rule.max_hits]),
    [
      ['chat:ip:abc:minute', 60, 8],
      ['chat:ip:abc:hour', 3600, 60],
      ['chat:ip:abc:day', 86_400, 200],
      ['chat:global:day', 86_400, 3000],
    ],
  );
  const env: Record<string, string> = {
    CHAT_LIMIT_PER_MINUTE: '3',
    CHAT_LIMIT_GLOBAL_PER_DAY: 'lots',
    CHAT_LIMIT_PER_DAY: '-1',
  };
  assert.deepEqual(
    limitsFromEnv((name) => env[name]),
    {...DEFAULT_RATE_LIMITS, perMinute: 3},
  );
});

test('rate limits: verdict from counts, with a retry time', () => {
  assert.deepEqual(verdictFrom([{key: 'a', hits: 8, max_hits: 8, retry_after_seconds: 20}]), {
    allowed: true,
  });
  assert.deepEqual(
    verdictFrom([
      {key: 'a', hits: 2, max_hits: 8, retry_after_seconds: 20},
      {key: 'b', hits: 61, max_hits: 60, retry_after_seconds: 0.2},
    ]),
    {allowed: false, retryAfterSeconds: 1},
  );
});

const headers = (values: Record<string, string>) => ({
  get: (name: string) => values[name] ?? null,
});

test('rate limits: callers are a verified user or a hashed IP, never a raw IP', async () => {
  assert.equal(bearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(bearerToken('Basic x'), null);
  assert.ok(looksLikeUserJwt('eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl'));
  assert.ok(!looksLikeUserJwt('sb_publishable_abc123'));
  assert.ok(!looksLikeUserJwt(null));

  assert.equal(
    clientIp(headers({'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '9.9.9.9'})),
    '1.2.3.4',
  );
  assert.equal(clientIp(headers({'x-forwarded-for': '5.6.7.8, 10.0.0.1'})), '5.6.7.8');
  assert.equal(clientIp(headers({})), 'unknown');

  const hashed = await hashIp('1.2.3.4', 'server-secret');
  assert.match(hashed, /^[0-9a-f]{32}$/);
  assert.ok(!hashed.includes('1.2.3.4'));
  assert.equal(hashed, await hashIp('1.2.3.4', 'server-secret'));
  assert.notEqual(hashed, await hashIp('1.2.3.4', 'other-secret'));
});

test('rate limit store sends the rules to chat_rate_limit_hit', async () => {
  const calls: [string, Record<string, unknown>][] = [];
  const client = {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      calls.push([fn, args]);
      return {data: [{key: 'k', hits: 1, max_hits: 8, retry_after_seconds: 30}], error: null};
    },
  } as unknown as SupabaseLike;
  const rules = rateLimitRules('user:u1', DEFAULT_RATE_LIMITS);
  const hits = await createRateLimitStore(client).hit(rules);
  assert.deepEqual(calls, [['chat_rate_limit_hit', {rules}]]);
  assert.equal(hits[0].hits, 1);
});

test('a rate-limited turn never reaches OpenRouter; invalid requests are not counted', async () => {
  const model = scriptedModel([{content: '{"lead_text": "Hi"}', toolCalls: []}]);
  let checks = 0;
  const blocked = async () => {
    checks += 1;
    return {allowed: false as const, retryAfterSeconds: 42};
  };
  await assert.rejects(
    answerChat({message: 'hello'}, {...fakes(), complete: model.complete, checkRateLimit: blocked}),
    (error: unknown) => error instanceof RateLimitError && error.retryAfterSeconds === 42,
  );
  assert.equal(model.requests.length, 0);

  await assert.rejects(
    answerChat({message: ''}, {...fakes(), complete: model.complete, checkRateLimit: blocked}),
    BadRequestError,
  );
  assert.equal(checks, 1);

  const allowed = await answerChat(
    {message: 'hello'},
    {...fakes(), complete: model.complete, checkRateLimit: async () => ({allowed: true})},
  );
  assert.equal(allowed.reply, 'Hi');
});

// --- Prompt document stays in sync -----------------------------------------

// --- Booking intents ----------------------------------------------------------
const NOW = new Date('2026-12-03T20:00:00Z'); // 4 Dec 2026, 01:30 in India

test("today's date is India's, and the model gets it for relative dates", async () => {
  assert.equal(indiaDate(NOW), '2026-12-04');
  assert.equal(todayNote(NOW), 'Today is Friday, 4 December 2026 (2026-12-04) in India.');
  const model = scriptedModel([{content: '{"lead_text": "Hi."}', toolCalls: []}]);
  await answerChat({message: 'hi'}, {...fakes(), complete: model.complete, now: () => NOW});
  assert.equal(model.requests[0].messages[1].role, 'system');
  assert.match(String(model.requests[0].messages[1].content), /2026-12-04/);
});

test('booking_action: only known types, real dates, real showrooms; hints cleaned', () => {
  const seen = new Map([
    ['A', car('A')],
    ['R', car('R', {stock_status: 'reserved'})],
  ]);
  const today = '2026-12-04';
  assert.deepEqual(
    resolveBookingAction(
      {
        type: 'Reschedule',
        booking_hint: 'the [Creta] one',
        preferred_date: '2026-12-12',
        showroom_city: 'mohali',
        car_id: 'A',
      },
      seen,
      today,
    ),
    {
      type: 'reschedule',
      booking_hint: 'the Creta one',
      preferred_date: '2026-12-12',
      showroom_city: 'Mohali',
    },
  );
  assert.deepEqual(resolveBookingAction({type: 'view'}, seen, today), {type: 'view'});
  // Past, too far ahead, impossible dates and unknown cities are dropped.
  for (const preferred_date of ['2026-12-03', '2027-02-03', '2026-02-30', 'Friday']) {
    assert.deepEqual(resolveBookingAction({type: 'cancel', preferred_date}, seen, today), {
      type: 'cancel',
    });
  }
  assert.deepEqual(resolveBookingAction({type: 'view', showroom_city: 'Delhi'}, seen, today), {
    type: 'view',
  });
  // Booking needs a car this turn's search returned, and it must be available.
  assert.deepEqual(resolveBookingAction({type: 'book', car_id: 'A'}, seen, today), {
    type: 'book',
    car_id: 'A',
  });
  assert.equal(resolveBookingAction({type: 'book', car_id: 'R'}, seen, today), null);
  assert.equal(resolveBookingAction({type: 'book', car_id: 'ZZZ'}, seen, today), null);
  assert.equal(resolveBookingAction({type: 'book'}, seen, today), null);
  // Anything else is not an action.
  for (const raw of [null, 'reschedule', {type: 'delete_all'}, {type: 'change_car'}]) {
    assert.equal(resolveBookingAction(raw, seen, today), null);
  }
});

test('a booking request returns booking_action without any booking lookup or OpenRouter extras', async () => {
  const deps = fakes();
  const model = scriptedModel([
    {
      content: JSON.stringify({
        lead_text: 'Sure, let me pull up your test drives.',
        cars: [],
        booking_action: {type: 'reschedule', preferred_date: '2026-12-11'},
      }),
      toolCalls: [],
    },
  ]);
  const response = await answerChat(
    {message: 'I want to reschedule my test drive to next Friday'},
    {...deps, complete: model.complete, now: () => NOW},
  );
  assert.deepEqual(response.booking_action, {type: 'reschedule', preferred_date: '2026-12-11'});
  assert.deepEqual(response.cars, []);
  assert.deepEqual(deps.calls, []);
  // The tools the model can call are the two searches only: no booking tools.
  assert.deepEqual(
    (model.requests[0].tools as {function: {name: string}}[]).map((tool) => tool.function.name),
    ['search_cars', 'search_policies'],
  );
});

test('booking a car: its card is always in the reply; other replies have booking_action null', async () => {
  const model = scriptedModel([
    {content: null, toolCalls: [toolCall('c1', 'search_cars', {make: 'Hyundai', model: 'Creta'})]},
    {
      content:
        '{"lead_text": "Tap Book Test Drive.", "cars": [], "booking_action": {"type": "book", "car_id": "A"}}',
      toolCalls: [],
    },
  ]);
  const response = await answerChat(
    {message: 'Can I test drive the Creta?'},
    {...fakes(), complete: model.complete, now: () => NOW},
  );
  assert.deepEqual(response.booking_action, {type: 'book', car_id: 'A'});
  assert.deepEqual(
    response.cars.map((row) => row.id),
    ['A'],
  );

  const plain = scriptedModel([{content: '{"lead_text": "Hello!"}', toolCalls: []}]);
  const hello = await answerChat({message: 'hi'}, {...fakes(), complete: plain.complete});
  assert.equal(hello.booking_action, null);
});

test('prompt: booking requests go to the secure panel; Rizz never asks for passwords or claims changes', () => {
  for (const rule of [
    '"booking_action"',
    'secure panel',
    'never ask for their name, phone number, email, password or booking ID',
    'Never say a booking was changed, cancelled or confirmed',
    '[Booking panel shown: reschedule]',
    "sign-in happens only in the app's secure sign-in form",
  ]) {
    assert.ok(SYSTEM_PROMPT.includes(rule), `prompt mentions: ${rule}`);
  }
});

test('docs/RIZZ_SYSTEM_PROMPT.md shows the exact prompt the function uses', () => {
  const doc = readFileSync(new URL('../docs/RIZZ_SYSTEM_PROMPT.md', import.meta.url), 'utf8');
  const block = doc.match(/## System prompt\s+```text\n([\s\S]*?)\n```/);
  assert.ok(block, 'the doc has a ```text block under "## System prompt"');
  assert.equal(block[1], SYSTEM_PROMPT);
});
