/**
 * End-to-end check of Rizz's discovery with quick replies, in a real browser
 * with the REAL chat handler and model: the page's calls to the chat Edge
 * Function are answered by `answerChat` (system prompt, profile extraction,
 * readiness gate) through OpenRouter, over a small in-memory inventory.
 * Supabase itself (auth, `cars` rows for the cards) is mocked.
 *
 * Not part of `npm test` (it needs Playwright, a dev server and an API key):
 *   VITE_SUPABASE_URL=http://mock-supabase.test \
 *   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npx vite --port 3100
 *   OPENROUTER_API_KEY=... node --experimental-strip-types \
 *     tests/e2e/rizzDiscovery.e2e.ts http://127.0.0.1:3100 [screenshot-dir]
 *
 * It checks the customer journey, not wording: buttons appear with each
 * discovery question, a tap sends its label as a chat message plus the
 * canonical selection and the previous profile, earlier requirements are
 * kept, no cards appear until the needs are understood, and the cards that
 * finally appear meet every requirement.
 */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import type {BrowserType, Route} from 'playwright';
import {answerChat, createProfileExtractor} from '../../supabase/functions/chat/handler.ts';
import {createOpenRouter, DEFAULT_CHAT_MODEL} from '../../supabase/functions/chat/openrouter.ts';
import {
  EMBEDDING_DIMENSIONS,
  type CarFilters,
  type CarRow,
  type RetrievalStore,
} from '../../supabase/functions/chat/router.ts';

const require = createRequire(import.meta.url);
// Playwright is installed with the browser, not as a project dependency.
const {chromium} = require('playwright') as {chromium: BrowserType};

const APP = process.argv[2] ?? 'http://127.0.0.1:3100';
const SHOTS = process.argv[3];
const SUPABASE = 'http://mock-supabase.test';
const apiKey = process.env.OPENROUTER_API_KEY?.trim();
if (!apiKey) {
  process.stderr.write('Set OPENROUTER_API_KEY to run this test.\n');
  process.exit(2);
}
const openRouter = createOpenRouter({
  apiKey,
  chatModel: process.env.CHAT_MODEL || DEFAULT_CHAT_MODEL,
});

const car = (id: string, make: string, model: string, extra: Partial<CarRow>): CarRow => ({
  id,
  make,
  model,
  variant: null,
  year: 2022,
  price_inr: 900_000,
  fuel_type: 'Petrol',
  transmission: 'Manual',
  body_type: 'Sedan',
  seating_capacity: 5,
  mileage_kmpl: 18,
  ev_range_km: null,
  city: 'Chandigarh',
  sector_location: 'Sector 26',
  stock_status: 'available',
  color: 'Polar White',
  summary_description: null,
  image_url: null,
  ...extra,
});

const INVENTORY: CarRow[] = [
  car('car-verna', 'Hyundai', 'Verna', {
    price_inr: 960_000,
    transmission: 'Automatic',
    mileage_kmpl: 18.6,
    summary_description: 'Petrol sedan with a smooth automatic, quiet at highway speeds.',
  }),
  car('car-amaze', 'Honda', 'Amaze', {
    price_inr: 680_000,
    color: 'Radiant Red',
    mileage_kmpl: 18.3,
    summary_description: 'Compact petrol sedan with a big boot, easy in the city.',
  }),
  car('car-ciaz', 'Maruti', 'Ciaz', {
    price_inr: 880_000,
    mileage_kmpl: 20.6,
    color: 'Pearl White',
    summary_description: 'Roomy petrol sedan, comfortable rear seat, good mileage.',
  }),
  car('car-dzire', 'Maruti', 'Dzire', {
    price_inr: 740_000,
    fuel_type: 'CNG',
    mileage_kmpl: 31.1,
    color: 'Magma Grey',
    summary_description: 'Very economical CNG sedan.',
  }),
  car('car-aura', 'Hyundai', 'Aura', {
    price_inr: 820_000,
    fuel_type: 'Diesel',
    mileage_kmpl: 25.4,
    color: 'Aqua Teal',
    summary_description: 'Frugal diesel sedan for long runs.',
  }),
  car('car-slavia', 'Skoda', 'Slavia', {
    price_inr: 1_250_000,
    transmission: 'Automatic',
    color: 'Rose Pink',
    summary_description: 'Premium turbo-petrol sedan.',
  }),
  car('car-creta', 'Hyundai', 'Creta', {
    price_inr: 1_395_000,
    body_type: 'SUV',
    fuel_type: 'Diesel',
    transmission: 'Automatic',
  }),
];
const byId = new Map(INVENTORY.map((row) => [row.id, row]));

const has = (value: string | null, needle?: string) =>
  !needle || (value ?? '').toLowerCase().includes(needle.toLowerCase());
const filterCars = (filters: CarFilters) =>
  INVENTORY.filter(
    (row) =>
      has(row.make, filters.make) &&
      has(row.model, filters.model) &&
      has(row.body_type, filters.body_type) &&
      has(row.fuel_type, filters.fuel_type) &&
      has(row.transmission, filters.transmission) &&
      has(row.color, filters.color) &&
      (filters.max_price_inr === undefined || (row.price_inr ?? 0) <= filters.max_price_inr) &&
      (!filters.stock_status || row.stock_status === filters.stock_status),
  )
    // oxlint-disable-next-line unicorn/no-array-sort -- filter() made a fresh array
    .sort((a, b) => (a.price_inr ?? 0) - (b.price_inr ?? 0));
const store: RetrievalStore = {
  keywordSearchCars: async (filters, limit) => filterCars(filters).slice(0, limit),
  matchCars: async (_query, _embedding, filters, limit) => filterCars(filters).slice(0, limit),
  matchPolicyChunks: async () => [],
};
const deps = {
  complete: openRouter.complete,
  // Ranking isn't under test here: a fixed vector keeps it cheap.
  embed: async () => Array.from({length: EMBEDDING_DIMENSIONS}, (_, i) => (i === 0 ? 1 : 0)),
  store,
  extractProfile: createProfileExtractor(openRouter.complete),
};

interface ChatRequestBody {
  message: string;
  history: {role: string; content: string}[];
  buyer_profile?: {color?: string; max_budget_inr?: number};
  selection?: {slot: string; value: string};
}
type ChatCall = {request: ChatRequestBody; response: Awaited<ReturnType<typeof answerChat>>};
const chatCalls: ChatCall[] = [];

async function handle(route: Route) {
  const request = route.request();
  const url = new URL(request.url());
  const json = (status: number, data: unknown, extra: Record<string, string> = {}) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: {'access-control-allow-origin': '*', ...extra},
      body: JSON.stringify(data),
    });
  if (request.method() === 'OPTIONS') {
    return route.fulfill({
      status: 200,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': '*',
      },
    });
  }
  if (url.pathname === '/functions/v1/chat') {
    const body = JSON.parse(request.postData() ?? '{}') as ChatRequestBody;
    const response = await answerChat(body, deps);
    chatCalls.push({request: body, response});
    return json(200, response);
  }
  if (url.pathname === '/rest/v1/cars') {
    const ids = (url.searchParams.get('id') ?? '')
      .replace(/^in\.\(|\)$/g, '')
      .split(',')
      .map((id) => id.replace(/"/g, ''))
      .filter(Boolean);
    const rows = ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
    return json(200, rows, {'content-range': `0-${Math.max(rows.length - 1, 0)}/${rows.length}`});
  }
  if (url.pathname.startsWith('/auth/v1/')) return json(200, {});
  return json(200, [], {'content-range': '0-0/0'});
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: {width: 400, height: 860},
    deviceScaleFactor: SHOTS ? 2 : 1,
  });
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  await page.route(`${SUPABASE}/**`, handle);
  await page.addInitScript(() => localStorage.setItem('tricity-rizz-guide-seen-v1', '1'));
  await page.goto(APP);
  await page
    .getByRole('navigation', {name: 'Primary navigation'})
    .getByRole('button', {name: 'Rizz AI'})
    .click();

  const shot = async (name: string) => {
    if (SHOTS) await page.screenshot({path: `${SHOTS}/${name}.png`});
  };
  const answers = page.getByRole('list', {name: 'Suggested answers'});
  const cards = page.getByRole('region', {name: 'Recommended cars'});
  const userBubbles = page.locator('ol[aria-label="Conversation"] > li p.rounded-br-md');
  /** Waits for the reply to a message (the typing indicator comes and goes). */
  const waitForReply = async (count: number) => {
    const deadline = Date.now() + 120_000;
    while (chatCalls.length < count && Date.now() < deadline) await page.waitForTimeout(250);
    assert.ok(chatCalls.length >= count, `reply ${count} did not arrive`);
    await page.getByRole('textbox', {name: 'Message Rizz AI'}).waitFor();
    await page.waitForTimeout(400);
  };
  const passed: string[] = [];
  const ok = (label: string) => {
    passed.push(label);
    process.stdout.write(`ok - ${label}\n`);
  };

  // 1. The pink sedan: no cards, a plain "none in stock", four colour buttons.
  await page
    .getByPlaceholder('Ask Rizz AI anything')
    .fill('My budget is around ₹10 lakh and I want a pink sedan.');
  await page.getByRole('button', {name: 'Send message'}).click();
  await waitForReply(1);
  await answers.waitFor();
  const first = chatCalls[0];
  assert.equal(await cards.count(), 0, 'no cards for an unavailable pink sedan');
  assert.deepEqual(await answers.getByRole('button').allTextContents(), [
    'Other colours are fine',
    'Similar shades only',
    'Only my requested colour',
    'Show available colours',
  ]);
  assert.equal(first.response.discovery?.status, 'color_unavailable');
  await shot('1-pink-sedan');
  ok('pink sedan: no cards, colour question with four buttons');

  // 2. Tap "Other colours are fine": sent as a chat message with the selection and profile.
  await answers.getByRole('button', {name: 'Other colours are fine'}).click();
  await userBubbles.filter({hasText: 'Other colours are fine'}).waitFor();
  await waitForReply(2);
  const second = chatCalls[1];
  assert.equal(second.request.message, 'Other colours are fine');
  assert.deepEqual(second.request.selection, {slot: 'color_flex', value: 'any'});
  assert.equal(second.request.buyer_profile?.color, 'pink');
  assert.equal(second.request.buyer_profile?.max_budget_inr, 1_000_000);
  assert.deepEqual(
    second.request.history.map((turn) => turn.role),
    ['user', 'assistant'],
  );
  assert.match(second.request.history[0].content, /pink sedan/);
  assert.equal(second.response.buyer_profile.color_flex, 'any');
  assert.equal(await cards.count(), 0, 'colour flexibility alone does not show cars');
  assert.equal(await answers.count(), 1, 'only the newest reply has buttons');
  await shot('2-other-colours');
  ok('tap: label shown as the customer message, selection + profile + history sent');

  // 3. Keep tapping sensible answers until Rizz recommends.
  const preferred = [/city and highway/i, /^petrol$/i, /balanced/i, /no preference/i];
  for (let step = 3; step <= 8 && (await cards.count()) === 0; step += 1) {
    const buttons = answers.getByRole('button');
    assert.ok((await buttons.count()) >= 3, `step ${step}: a question without 3-4 buttons`);
    const labels = await buttons.allTextContents();
    const label = preferred.map((p) => labels.find((l) => p.test(l))).find(Boolean) ?? labels[0];
    await buttons.filter({hasText: label}).first().click();
    await waitForReply(step);
    await shot(`${step}-${label.replace(/\W+/g, '-').toLowerCase()}`);
  }
  await cards.waitFor();
  const final = chatCalls.at(-1)!;
  const shown = final.response.cars;
  assert.ok(shown.length > 0);
  for (const row of shown) {
    assert.match(row.body_type ?? '', /sedan/i, `${row.model} is a sedan`);
    assert.ok((row.price_inr ?? 0) <= 1_000_000, `${row.model} is within ₹10 lakh`);
    assert.equal(row.fuel_type, 'Petrol', `${row.model} is petrol`);
  }
  assert.equal(await answers.count(), 0, 'no buttons with recommendations');
  for (const call of chatCalls.slice(1))
    assert.equal(call.request.buyer_profile?.max_budget_inr, 1_000_000, 'budget kept every turn');
  // Each tapped answer is part of the conversation history from then on.
  assert.ok(
    chatCalls[2].request.history.some(
      (turn) => turn.role === 'user' && turn.content === 'Other colours are fine',
    ),
    'the tapped answer is in the next request’s history',
  );
  const asked = chatCalls.flatMap((call) =>
    call.response.quick_replies.slice(0, 1).map((q) => q.slot),
  );
  assert.equal(new Set(asked).size, asked.length, `no question asked twice: ${asked.join(', ')}`);
  ok(
    `recommendations after ${chatCalls.length} turns: ${shown.map((row) => row.model).join(', ')}`,
  );

  // 4. Typing still works next to the buttons' flow.
  await page.getByPlaceholder('Ask Rizz AI anything').fill('Which of these is cheaper to run?');
  await page.getByRole('button', {name: 'Send message'}).click();
  await waitForReply(chatCalls.length + 1);
  await shot('9-typed-follow-up');
  ok('free-text follow-up still answered');

  assert.deepEqual(pageErrors, []);
  ok('no page errors');
  for (const call of chatCalls) {
    process.stdout.write(
      `\n> ${call.request.message}${call.request.selection ? ' [tap]' : ''}\n  rizz: ${call.response.reply.replace(/\n+/g, ' / ')}\n  buttons: ${call.response.quick_replies.map((q) => q.label).join(' | ') || 'none'}\n  cards: ${call.response.cars.map((row) => row.model).join(', ') || 'none'}\n`,
    );
  }
  await browser.close();
  process.stdout.write(`\n${passed.length} checks passed\n`);
}

main().catch((error) => {
  process.stderr.write(`FAIL: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
