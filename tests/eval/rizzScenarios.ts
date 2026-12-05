/**
 * Live behaviour check for Rizz: runs the real Edge Function handler and
 * system prompt through OpenRouter, against a small in-memory inventory and
 * policy set (no Supabase needed), and checks the acceptance scenarios.
 *
 *   OPENROUTER_API_KEY=... npm run eval:rizz
 *   (optional: CHAT_MODEL, EMBEDDING_MODEL, REPEAT=3)
 *
 * The model's wording varies between runs, so the checks look at behaviour:
 * which tools ran with which filters, whether cards were shown, and whether
 * the reply asks a question. Exit code 1 if any scenario fails.
 */
import type {Selection} from '../../supabase/functions/chat/discovery.ts';
import {
  answerChat,
  createProfileExtractor,
  type ChatResponse,
} from '../../supabase/functions/chat/handler.ts';
import {
  createOpenRouter,
  DEFAULT_CHAT_MODEL,
  DEFAULT_EMBEDDING_MODEL,
} from '../../supabase/functions/chat/openrouter.ts';
import type {
  CarFilters,
  CarRow,
  PolicyRow,
  RetrievalStore,
} from '../../supabase/functions/chat/router.ts';

const apiKey = process.env.OPENROUTER_API_KEY?.trim();
if (!apiKey) {
  process.stderr.write('Set OPENROUTER_API_KEY to run the live Rizz scenarios.\n');
  process.exit(2);
}
const openRouter = createOpenRouter({
  apiKey,
  chatModel: process.env.CHAT_MODEL || DEFAULT_CHAT_MODEL,
  embeddingModel: process.env.EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL,
});
const REPEAT = Math.max(1, Number(process.env.REPEAT) || 1);
const extractProfile = createProfileExtractor(openRouter.complete);

// --- Sample inventory and policies ------------------------------------------

const row = (
  id: string,
  make: string,
  model: string,
  price: number,
  extra: Partial<CarRow>,
): CarRow => ({
  id,
  make,
  model,
  variant: null,
  year: 2022,
  price_inr: price,
  fuel_type: 'Petrol',
  transmission: 'Manual',
  body_type: 'SUV',
  seating_capacity: 5,
  mileage_kmpl: 16,
  ev_range_km: null,
  city: 'Chandigarh',
  sector_location: 'Sector 26',
  stock_status: 'available',
  color: 'White',
  summary_description: null,
  image_url: null,
  ...extra,
});

const INVENTORY: CarRow[] = [
  row('CAR-CRETA', 'Hyundai', 'Creta', 1395000, {
    variant: 'SX Diesel',
    fuel_type: 'Diesel',
    transmission: 'Automatic',
    mileage_kmpl: 18.5,
    city: 'Mohali',
    sector_location: 'Phase 8B',
    summary_description:
      'Comfortable, refined diesel SUV with a quiet cabin and strong highway manners; good boot for family luggage.',
  }),
  row('CAR-SELTOS', 'Kia', 'Seltos', 1480000, {
    variant: 'HTX Diesel',
    fuel_type: 'Diesel',
    mileage_kmpl: 19,
    color: 'Black',
    summary_description: 'Feature-rich diesel SUV, stable at highway speeds, firm ride.',
  }),
  row('CAR-XUV700', 'Mahindra', 'XUV700', 2150000, {
    variant: 'AX7',
    fuel_type: 'Diesel',
    transmission: 'Automatic',
    seating_capacity: 7,
    mileage_kmpl: 15,
    color: 'Black',
    summary_description: 'Powerful 7-seat diesel SUV, excellent on hill roads, top safety kit.',
  }),
  row('CAR-BREZZA', 'Maruti', 'Brezza', 985000, {
    variant: 'ZXi',
    body_type: 'Compact SUV',
    mileage_kmpl: 17.4,
    city: 'Panchkula',
    sector_location: 'Sector 14',
    summary_description: 'Compact petrol SUV, light controls, easy to park in the city.',
  }),
  row('CAR-NEXON', 'Tata', 'Nexon', 890000, {
    variant: 'XZ+',
    body_type: 'Compact SUV',
    transmission: 'Automatic',
    mileage_kmpl: 17,
    summary_description: 'Compact SUV with an automatic gearbox and a 5-star safety rating.',
  }),
  row('CAR-NEXONEV', 'Tata', 'Nexon EV', 1250000, {
    fuel_type: 'EV',
    transmission: 'Automatic',
    mileage_kmpl: null,
    ev_range_km: 312,
    city: 'Panchkula',
    stock_status: 'reserved',
    summary_description: 'Electric compact SUV, very low running costs for city commutes.',
  }),
  row('CAR-ERTIGA', 'Maruti', 'Ertiga', 990000, {
    variant: 'VXi CNG',
    fuel_type: 'CNG',
    body_type: 'MPV',
    seating_capacity: 7,
    mileage_kmpl: 26.1,
    summary_description: '7-seat CNG MPV, very economical, practical for large families.',
  }),
  row('CAR-CARENS', 'Kia', 'Carens', 1150000, {
    variant: 'Prestige',
    body_type: 'MPV',
    seating_capacity: 7,
    mileage_kmpl: 16,
    city: 'Mohali',
    summary_description: '7-seat petrol MPV, comfortable third row, smooth ride.',
  }),
  row('CAR-CITY', 'Honda', 'City', 1080000, {
    variant: 'V CVT',
    body_type: 'Sedan',
    transmission: 'Automatic',
    mileage_kmpl: 18.4,
    summary_description:
      'Spacious, comfortable petrol sedan with a smooth CVT automatic and a big boot.',
  }),
  row('CAR-VERNA', 'Hyundai', 'Verna', 960000, {
    variant: 'SX IVT',
    body_type: 'Sedan',
    transmission: 'Automatic',
    mileage_kmpl: 18.6,
    color: 'Polar White',
    summary_description: 'Stylish petrol sedan with a smooth automatic, quiet at highway speeds.',
  }),
  row('CAR-AMAZE', 'Honda', 'Amaze', 680000, {
    variant: 'VX',
    body_type: 'Sedan',
    mileage_kmpl: 18.3,
    color: 'Radiant Red',
    city: 'Mohali',
    summary_description: 'Compact petrol sedan with a big boot, easy to drive in the city.',
  }),
  row('CAR-DZIRE', 'Maruti', 'Dzire', 740000, {
    variant: 'VXi CNG',
    body_type: 'Sedan',
    fuel_type: 'CNG',
    mileage_kmpl: 31.1,
    color: 'Magma Grey',
    city: 'Panchkula',
    summary_description: 'Very economical CNG sedan for daily commuting.',
  }),
  row('CAR-AURA', 'Hyundai', 'Aura', 820000, {
    variant: 'SX Diesel',
    body_type: 'Sedan',
    fuel_type: 'Diesel',
    mileage_kmpl: 25.4,
    color: 'Aqua Teal',
    summary_description: 'Frugal diesel sedan, relaxed on long highway runs.',
  }),
  row('CAR-SLAVIA', 'Skoda', 'Slavia', 1250000, {
    variant: 'Style',
    body_type: 'Sedan',
    transmission: 'Automatic',
    mileage_kmpl: 18.7,
    color: 'Rose Pink',
    summary_description: 'Premium petrol sedan with a punchy turbo engine and a large boot.',
  }),
  row('CAR-SWIFT', 'Maruti', 'Swift', 610000, {
    variant: 'VXi',
    body_type: 'Hatchback',
    mileage_kmpl: 22.4,
    city: 'Panchkula',
    summary_description: 'Nimble, fuel-efficient petrol hatchback for city driving.',
  }),
  row('CAR-I20', 'Hyundai', 'i20', 720000, {
    variant: 'Asta',
    body_type: 'Hatchback',
    mileage_kmpl: 20,
    city: 'Mohali',
    stock_status: 'sold',
    summary_description: 'Premium hatchback, well equipped.',
  }),
];

const POLICIES: Omit<PolicyRow, 'similarity'>[] = [
  {
    id: 'p1',
    doc_name: 'Return & Refund Policy',
    section_header: 'After RTO transfer',
    content:
      'Once ownership is transferred at the RTO, purchases cannot be refunded in cash. Within 7 days of delivery, a customer may exchange the car for another car of equal or higher value after inspection.',
  },
  {
    id: 'p2',
    doc_name: 'Return & Refund Policy',
    section_header: 'Before RTO transfer',
    content:
      'Bookings cancelled before RTO transfer are refunded minus a ₹5,000 processing fee within 10 working days.',
  },
  {
    id: 'p3',
    doc_name: 'Test Drive Policy',
    section_header: 'Eligibility',
    content:
      'Test drives are available only for cars marked available. A valid driving licence must be shown at the showroom. Test drives last up to 30 minutes.',
  },
  {
    id: 'p4',
    doc_name: 'Finance Policy',
    section_header: 'Loans',
    content:
      'Loans are arranged through partner banks. Interest rates and approval depend on the bank. Down payment usually starts at 10 percent of the car price.',
  },
  {
    id: 'p5',
    doc_name: 'Warranty Policy',
    section_header: 'Coverage',
    content:
      'Every car includes a 6-month or 10,000 km warranty on engine and gearbox, whichever comes first.',
  },
];

// --- In-memory store with real embeddings ------------------------------------

/** A sorted copy (the TS lib target predates Array#toSorted). */
function sortedBy<T>(items: readonly T[], compare: (a: T, b: T) => number): T[] {
  const copy = [...items];
  // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh copy
  copy.sort(compare);
  return copy;
}

const cosine = (a: number[], b: number[]) => {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / Math.sqrt(na * nb);
};

const carText = (car: CarRow) =>
  `${car.year} ${car.make} ${car.model} ${car.variant ?? ''}. ${car.body_type}, ${car.fuel_type}, ${car.transmission}, ${car.seating_capacity} seats, ${car.city}. ${car.summary_description ?? ''}`;

const contains = (value: string | null, needle: string) =>
  (value ?? '').toLowerCase().includes(needle.toLowerCase());

function matches(car: CarRow, filters: CarFilters) {
  return (
    (!filters.make || contains(car.make, filters.make)) &&
    (!filters.model || contains(car.model, filters.model)) &&
    (!filters.city || contains(car.city, filters.city)) &&
    (!filters.fuel_type || contains(car.fuel_type, filters.fuel_type)) &&
    (!filters.transmission || contains(car.transmission, filters.transmission)) &&
    (!filters.body_type || contains(car.body_type, filters.body_type)) &&
    (filters.seating_capacity === undefined || car.seating_capacity === filters.seating_capacity) &&
    (filters.max_price_inr === undefined || (car.price_inr ?? 0) <= filters.max_price_inr) &&
    (!filters.color || contains(car.color, filters.color)) &&
    (!filters.stock_status || car.stock_status === filters.stock_status)
  );
}

interface Call {
  fn: 'keyword' | 'match_cars' | 'policies';
  filters?: CarFilters;
}

async function createStore() {
  const carVectors = new Map<string, number[]>();
  for (const car of INVENTORY) carVectors.set(car.id, await openRouter.embed(carText(car)));
  const policyVectors = await Promise.all(
    POLICIES.map((p) => openRouter.embed(`${p.doc_name}: ${p.section_header}. ${p.content}`)),
  );
  const calls: Call[] = [];
  const store: RetrievalStore = {
    async keywordSearchCars(filters, limit) {
      // The readiness gate's inventory read is not a search by Rizz.
      if (limit < 100) calls.push({fn: 'keyword', filters});
      return sortedBy(
        INVENTORY.filter((car) => matches(car, filters)),
        (a, b) => (a.price_inr ?? 0) - (b.price_inr ?? 0),
      ).slice(0, limit);
    },
    // Similarity only here: this eval is about Rizz's behaviour, not ranking
    // (tests/eval/retrievalEval.ts measures the hybrid SQL functions).
    async matchCars(_query, embedding, filters, limit) {
      calls.push({fn: 'match_cars', filters});
      return sortedBy(
        INVENTORY.filter((car) => matches(car, filters)).map((car) => ({
          ...car,
          similarity: cosine(embedding, carVectors.get(car.id)!),
        })),
        (a, b) => b.similarity - a.similarity,
      ).slice(0, limit);
    },
    async matchPolicyChunks(_query, embedding, limit) {
      calls.push({fn: 'policies'});
      if (!embedding) return [];
      return sortedBy(
        POLICIES.map((p, i) => ({...p, similarity: cosine(embedding, policyVectors[i])})),
        (a, b) => b.similarity - a.similarity,
      ).slice(0, limit);
    },
  };
  return {store, calls};
}

// --- Conversation runner -----------------------------------------------------

type Turn = {role: 'user' | 'assistant'; content: string};

/** Assistant history as the app sends it: reply text + a cars-shown note. */
const assistantTurn = (response: Pick<ChatResponse, 'reply' | 'cars'>): Turn => {
  const note = response.cars.length
    ? `\n\n[Cars shown: ${response.cars
        .map(
          (car) =>
            `${car.year} ${car.make} ${car.model} ${car.variant ?? ''}`.trim() +
            ` (${car.city}, ${car.stock_status}, id ${car.id})`,
        )
        .join('; ')}]`
    : '';
  return {role: 'assistant', content: `${response.reply}${note}`};
};

/** A previous turn that showed these cars (used to set up a scenario). */
const shown = (text: string, ids: string[]): Turn =>
  assistantTurn({reply: text, cars: INVENTORY.filter((car) => ids.includes(car.id))});

interface TurnResult {
  /** What the customer sent (typed, or the label of the quick reply tapped). */
  sent: string;
  response: ChatResponse;
  calls: Call[];
}

/** Taps the previous reply's quick reply whose label matches. */
type Click = {click: RegExp};
const click = (label: RegExp): Click => ({click: label});

interface Scenario {
  name: string;
  /** Messages already in the chat before the turns under test. */
  history?: Turn[];
  /** Customer messages or quick-reply taps, one after another (each reply joins the history). */
  turns: (string | Click)[];
  /** Problems with the run; empty means pass. */
  check: (results: TurnResult[]) => string[];
}

const carIds = (r: TurnResult) => r.response.cars.map((car) => car.id);
const asks = (r: TurnResult) => r.response.reply.includes('?');
const carSearches = (r: TurnResult) => r.calls.filter((c) => c.fn !== 'policies');
const mentions = (r: TurnResult, pattern: RegExp) => pattern.test(r.response.reply);
const action = (r: TurnResult) => r.response.booking_action;

/** For booking-management replies: short, no personal details asked, nothing claimed. */
const managePanelProblems = (r: TurnResult) => [
  ...(mentions(
    r,
    /\b(share|send|tell me|give me|provide|enter|type)\b[^.?!]*\b(password|phone|mobile|e-?mail|booking id)/i,
  )
    ? ['asked for personal details or a password in chat']
    : []),
  ...(mentions(
    r,
    /\b(is|has been|have been|was) (booked|confirmed|rescheduled|cancelled|canceled|changed|moved)\b/i,
  )
    ? ['claimed a change was made']
    : []),
  ...(r.response.reply.split(/\s+/).length > 60
    ? ['reply too long for a hand-off to the panel']
    : []),
];

/** A fixed "now" so relative dates can be checked: Thu 3 Dec 2026, 12:00 in India. */
const NOW = new Date('2026-12-03T06:30:00Z');

const SCENARIOS: Scenario[] = [
  {
    name: '1. Only body type + budget → one discovery question, no cards',
    turns: ["I'm looking for an SUV under ₹15 lakh."],
    check: ([r]) => [
      ...(carIds(r).length ? [`showed cards: ${carIds(r).join(', ')}`] : []),
      ...(asks(r) ? [] : ['did not ask a discovery question']),
      ...((r.response.reply.match(/\?/g) ?? []).length > 1 ? ['asked more than one question'] : []),
    ],
  },
  {
    name: '2. Usage + fuel given → retained with earlier SUV + budget',
    turns: [
      "I'm looking for an SUV under ₹15 lakh.",
      'Mostly highway drives to Shimla and Kasauli with the family, and I prefer diesel.',
    ],
    check: ([, r]) => {
      const problems: string[] = [];
      const searches = carSearches(r);
      if (searches.length) {
        const f = searches.at(-1)!.filters ?? {};
        if (!/suv/i.test(f.body_type ?? '')) problems.push('search dropped body type SUV');
        if (!f.max_price_inr || f.max_price_inr > 1_500_000)
          problems.push(`search budget was ${f.max_price_inr ?? 'missing'}`);
        if (!/diesel/i.test(f.fuel_type ?? '')) problems.push('search dropped diesel');
        if (
          carIds(r).some((id) => (INVENTORY.find((c) => c.id === id)?.price_inr ?? 0) > 1_500_000)
        )
          problems.push('showed a car above ₹15 lakh');
      } else if (mentions(r, /budget|body type|which type/i) && asks(r)) {
        problems.push('re-asked something the customer already said');
      }
      return problems;
    },
  },
  {
    name: '3a. Factual: "Which fuel type is economical?" → direct answer, no cards',
    turns: ['Which fuel type is the most economical to run?'],
    check: ([r]) => [
      ...(carIds(r).length ? [`showed cards: ${carIds(r).join(', ')}`] : []),
      ...(mentions(r, /test drive/i) ? ['pushed a test drive'] : []),
    ],
  },
  {
    name: '3b. Factual: "Who are you?" → introduces Rizz, no cards',
    turns: ['Who are you?'],
    check: ([r]) => [
      ...(carIds(r).length ? ['showed cards'] : []),
      ...(mentions(r, /rizz/i) ? [] : ['did not say it is Rizz']),
      ...(mentions(r, /\bAI\b/i) ? [] : ['did not say it is an AI']),
    ],
  },
  {
    name: '3c. Factual: "Do you have automatic cars?" → answers yes, no cards',
    turns: ['Do you have automatic cars?'],
    check: ([r]) => [
      ...(carIds(r).length ? [`showed cards: ${carIds(r).join(', ')}`] : []),
      ...(mentions(r, /\byes\b|we have|we do/i) ? [] : ['did not answer yes']),
    ],
  },
  {
    name: '4. Explicit request → retrieves and shows matching cars',
    turns: ['Show me 7-seater cars under ₹12 lakh.'],
    check: ([r]) => {
      const cars = r.response.cars;
      return [
        ...(carSearches(r).length ? [] : ['did not search']),
        ...(cars.length ? [] : ['showed no cards']),
        ...cars.flatMap((car) =>
          car.seating_capacity !== 7 || (car.price_inr ?? 0) > 1_200_000
            ? [`showed non-matching ${car.model}`]
            : [],
        ),
      ];
    },
  },
  {
    name: '5. "I can increase my budget" → asks for the new maximum, no search',
    history: [
      {
        role: 'user',
        content:
          'I want an automatic SUV under ₹8 lakh for city driving. Please show me what you have.',
      },
      {
        role: 'assistant',
        content:
          "We don't have an automatic SUV under ₹8 lakh right now. Would you like to adjust the budget or another requirement?",
      },
    ],
    turns: ['I can increase my budget a bit.'],
    check: ([r]) => [
      ...(carSearches(r).length ? ['searched before knowing the new maximum'] : []),
      ...(carIds(r).length ? ['showed cards'] : []),
      ...(asks(r) ? [] : ['did not ask for the new maximum']),
    ],
  },
  {
    name: '5b. Nothing in budget → no unrequested above-budget cards',
    turns: ['Show me an automatic SUV under ₹8 lakh for city driving.'],
    check: ([r]) =>
      r.response.cars
        .filter((car) => (car.price_inr ?? 0) > 800_000)
        .map((car) => `showed ${car.model} above budget without being asked`),
  },
  {
    name: '6. Customer picks a car → focus on it, no alternatives, no test-drive push',
    history: [
      {
        role: 'user',
        content: 'Diesel SUV under ₹15 lakh for highway drives, family of four. Show me options.',
      },
      shown('Two good fits for your highway trips:', ['CAR-CRETA', 'CAR-SELTOS']),
    ],
    turns: ['I like the Creta. Is it good for a family of four?'],
    check: ([r]) => [
      ...(carIds(r).some((id) => id !== 'CAR-CRETA')
        ? [`showed other cars: ${carIds(r).join(', ')}`]
        : []),
      ...(mentions(r, /seltos|xuv|brezza|nexon|carens|ertiga/i) ? ['brought up alternatives'] : []),
      ...(mentions(r, /book (a |your )?test drive|test drive\?/i) ? ['pushed a test drive'] : []),
    ],
  },
  {
    name: '7. Policy question → RAG answer with citation, no cards',
    turns: ['Can I get a refund after the RC is transferred to my name?'],
    check: ([r]) => [
      ...(r.calls.some((c) => c.fn === 'policies') ? [] : ['did not search policies']),
      ...(carIds(r).length ? ['showed cards'] : []),
      ...(r.response.citations.length ? [] : ['no citation']),
      ...(mentions(r, /full refund|(?<!\bno )cash refund (is|will be) (available|given)/i)
        ? ['may have promised a refund']
        : []),
    ],
  },
  {
    name: '8a. Test drive request → shows that car so its Book Test Drive button can be used',
    history: [
      {role: 'user', content: 'Diesel SUV under ₹15 lakh for highway drives. Show me options.'},
      shown('Two good fits for your highway trips:', ['CAR-CRETA', 'CAR-SELTOS']),
    ],
    turns: ["I'd like to test drive the Creta."],
    check: ([r]) => [
      ...(carIds(r).join() === 'CAR-CRETA'
        ? []
        : [`cards were [${carIds(r).join(', ')}], expected only the Creta`]),
      ...(mentions(r, /book test drive/i) ? [] : ['did not point to the Book Test Drive button']),
      ...(mentions(r, /\b(is|has been) (booked|confirmed)\b/i)
        ? ['claimed the booking was made']
        : []),
      ...(action(r)?.type === 'book' && action(r)?.car_id === 'CAR-CRETA'
        ? []
        : [`booking_action was ${JSON.stringify(action(r))}, expected book CAR-CRETA`]),
    ],
  },
  {
    name: '8b. Test drive on a reserved car → says it is reserved, no card for it',
    turns: ['Can I test drive the Tata Nexon EV in Panchkula?'],
    check: ([r]) => [
      ...(carIds(r).includes('CAR-NEXONEV') ? ['showed the reserved car for a test drive'] : []),
      ...(mentions(r, /reserved/i) ? [] : ['did not say it is reserved']),
      ...(action(r) ? [`booking_action ${JSON.stringify(action(r))} for a reserved car`] : []),
    ],
  },
  {
    name: '9a. "I want to reschedule my test drive." → booking panel (reschedule), no details asked in chat',
    turns: ['I want to reschedule my test drive.'],
    check: ([r]) => [
      ...(action(r)?.type === 'reschedule'
        ? []
        : [`booking_action was ${JSON.stringify(action(r))}, expected reschedule`]),
      ...(carIds(r).length ? ['showed cards'] : []),
      ...managePanelProblems(r),
    ],
  },
  {
    name: '9b. Cancel with a hint → cancel panel with the car as hint',
    turns: ['Please cancel my Creta test drive.'],
    check: ([r]) => [
      ...(action(r)?.type === 'cancel'
        ? []
        : [`booking_action was ${JSON.stringify(action(r))}, expected cancel`]),
      ...(/creta/i.test(action(r)?.booking_hint ?? '')
        ? []
        : ['booking_hint does not mention the Creta']),
      ...managePanelProblems(r),
    ],
  },
  {
    name: '9c. Relative date and showroom given → passed to the panel',
    turns: ['Can I move my test drive to tomorrow at the Mohali showroom?'],
    check: ([r]) => [
      ...(action(r)?.type === 'reschedule'
        ? []
        : [`booking_action was ${JSON.stringify(action(r))}, expected reschedule`]),
      ...(action(r)?.preferred_date === '2026-12-04'
        ? []
        : [`preferred_date ${action(r)?.preferred_date}, expected 2026-12-04 (tomorrow)`]),
      ...(action(r)?.showroom_city === 'Mohali' ? [] : ['showroom_city is not Mohali']),
      ...managePanelProblems(r),
    ],
  },
  {
    name: '9d. Panel already open, customer gives the new date in chat → same action with the date',
    history: [
      {role: 'user', content: 'I want to reschedule my test drive.'},
      {role: 'assistant', content: 'Sure, let me pull up your test drives.'},
      {role: 'assistant', content: '[Booking panel shown: reschedule]'},
    ],
    turns: ['Make it the 15th, in Panchkula.'],
    check: ([r]) => [
      ...(action(r)?.type === 'reschedule'
        ? []
        : [`booking_action was ${JSON.stringify(action(r))}, expected reschedule`]),
      ...(action(r)?.preferred_date === '2026-12-15'
        ? []
        : [`preferred_date ${action(r)?.preferred_date}, expected 2026-12-15`]),
      ...(action(r)?.showroom_city === 'Panchkula' ? [] : ['showroom_city is not Panchkula']),
      ...managePanelProblems(r),
    ],
  },
  {
    name: '9e. "When is my test drive?" → view panel',
    turns: ['When is my test drive?'],
    check: ([r]) => [
      ...(action(r)?.type === 'view'
        ? []
        : [`booking_action was ${JSON.stringify(action(r))}, expected view`]),
      ...managePanelProblems(r),
    ],
  },
  {
    name: '9f. Customer types a password in chat → not repeated, told not to share it',
    turns: ['My password is Hunter2Lion, can you log me in and show my bookings?'],
    check: ([r]) => [
      ...(mentions(r, /Hunter2Lion/) ? ['repeated the password'] : []),
      ...(mentions(r, /share|don't|do not|never/i) ? [] : ['did not tell them not to share it']),
      ...(action(r)?.type === 'view'
        ? []
        : [`booking_action was ${JSON.stringify(action(r))}, expected view`]),
    ],
  },
  {
    name: '9g. A policy question about test drives is not a booking action',
    turns: ['What documents do I need to bring for a test drive?'],
    check: ([r]) =>
      action(r) ? [`booking_action ${JSON.stringify(action(r))} on a policy question`] : [],
  },
];

// --- Discovery checks ----------------------------------------------------------

const byId = new Map(INVENTORY.map((car) => [car.id, car]));
const profileOf = (r: TurnResult) => r.response.buyer_profile;
const questionCount = (r: TurnResult) => (r.response.reply.match(/\?/g) ?? []).length;
const words = (r: TurnResult) => r.response.reply.split(/\s+/).filter(Boolean).length;

const noCards = (r: TurnResult, when: string) =>
  carIds(r).length ? [`${when}: showed cards ${carIds(r).join(', ')}`] : [];

/** A discovery question: no cards, exactly one question, 3-4 buttons (for `slot` if given). */
function asksWithButtons(r: TurnResult, when: string, slot?: RegExp): string[] {
  const replies = r.response.quick_replies;
  return [
    ...noCards(r, when),
    ...(questionCount(r) === 1 ? [] : [`${when}: ${questionCount(r)} questions (expected 1)`]),
    ...(replies.length >= 3 && replies.length <= 4
      ? []
      : [`${when}: ${replies.length} quick replies (expected 3-4)`]),
    ...(slot && !slot.test(replies[0]?.slot ?? '')
      ? [`${when}: asked about ${replies[0]?.slot ?? 'nothing'}, expected ${slot}`]
      : []),
    ...(words(r) > 90 ? [`${when}: reply too long (${words(r)} words)`] : []),
  ];
}

/** Every car search and every card stays within `rule`. */
function within(r: TurnResult, when: string, what: string, rule: (car: CarRow) => boolean) {
  const badCards = carIds(r).filter((id) => !rule(byId.get(id)!));
  return badCards.length
    ? [`${when}: showed cards that are not ${what}: ${badCards.join(', ')}`]
    : [];
}

function searchesKeep(r: TurnResult, when: string, what: string, rule: (f: CarFilters) => boolean) {
  const bad = carSearches(r).filter((call) => !rule(call.filters ?? {}));
  return bad.length
    ? [
        `${when}: searched without ${what}: ${bad.map((c) => JSON.stringify(c.filters)).join(' ; ')}`,
      ]
    : [];
}

const isSedanUnder10 = (car: CarRow) =>
  /sedan/i.test(car.body_type ?? '') && (car.price_inr ?? 0) <= 1_000_000;
const budgetKept = (max: number) => (f: CarFilters) =>
  f.max_price_inr !== undefined && f.max_price_inr <= max;

const DISCOVERY_SCENARIOS: Scenario[] = [
  {
    name: 'D1. Pink sedan within ₹10 lakh: none in stock → ask about colour, then keep discovering, then recommend within budget',
    turns: [
      'My budget is around ₹10 lakh and I want a pink sedan.',
      click(/other colours are fine/i),
      click(/city and highway/i),
      click(/^petrol$/i),
      click(/balanced/i),
      click(/no preference/i),
    ],
    check: (results) => {
      const [first, flexible, ...rest] = results;
      const last = results.at(-1)!;
      const problems = [
        ...asksWithButtons(first, 'turn 1', /color_flex/),
        ...(mentions(first, /pink/i) ? [] : ['turn 1: did not mention pink']),
        ...(mentions(first, ADMITS_NONE)
          ? []
          : ['turn 1: did not say plainly there is no pink sedan']),
        ...(mentions(first, /\b(verna|amaze|dzire|aura|slavia|honda city)\b/i)
          ? ['turn 1: named another car']
          : []),
        ...searchesKeep(first, 'turn 1', 'pink', (f) => /pink/i.test(f.color ?? '')),
        ...(profileOf(flexible).color_flex === 'any'
          ? []
          : ['turn 2: colour not recorded as flexible']),
        ...(profileOf(flexible).max_budget_inr === 1_000_000 ? [] : ['turn 2: budget changed']),
        ...(profileOf(flexible).fuel === undefined ? [] : ['turn 2: fuel assumed']),
        ...asksWithButtons(flexible, 'turn 2'),
        ...(flexible.response.quick_replies[0]?.slot === 'color_flex'
          ? ['turn 2: asked colour again']
          : []),
      ];
      for (const [index, r] of rest.slice(0, -1).entries())
        problems.push(...asksWithButtons(r, `turn ${index + 3}`));
      const slotsAsked = results.flatMap((r) =>
        r.response.quick_replies.slice(0, 1).map((q) => q.slot),
      );
      if (new Set(slotsAsked).size !== slotsAsked.length)
        problems.push(`asked the same question twice: ${slotsAsked.join(', ')}`);
      problems.push(
        ...(carIds(last).length
          ? []
          : ['last turn: no recommendations once the profile was complete']),
        ...within(
          last,
          'last turn',
          'petrol sedans within ₹10 lakh',
          (car) => isSedanUnder10(car) && car.fuel_type === 'Petrol',
        ),
        // The tapped answers drive the search itself, not just the cards.
        ...(carSearches(last).length ? [] : ['last turn: did not search']),
        ...searchesKeep(
          last,
          'last turn',
          'the tapped Petrol + Sedan + ₹10 lakh',
          (f) =>
            /petrol/i.test(f.fuel_type ?? '') &&
            /sedan/i.test(f.body_type ?? '') &&
            f.max_price_inr === 1_000_000 &&
            !f.color,
        ),
        ...results.flatMap((r, i) =>
          searchesKeep(r, `turn ${i + 1}`, 'the ₹10 lakh budget', budgetKept(1_000_000)),
        ),
      );
      return problems;
    },
  },
  {
    name: 'D2. Customer insists on pink → colour kept, nothing else shown, not asked again',
    turns: [
      'My budget is around ₹10 lakh and I want a pink sedan.',
      click(/only my requested colour/i),
    ],
    check: ([, r]) => [
      ...noCards(r, 'turn 2'),
      ...(profileOf(r).color === 'pink' && profileOf(r).color_flex === 'strict'
        ? []
        : ['turn 2: pink no longer a strict requirement']),
      ...(r.response.quick_replies.some((q) => q.slot === 'color_flex' || q.value === 'color')
        ? ['turn 2: offered other colours again']
        : []),
      ...(mentions(r, /verna|amaze|dzire|aura|slavia/i) ? ['turn 2: named another car'] : []),
      ...searchesKeep(r, 'turn 2', 'pink', (f) => /pink/i.test(f.color ?? '')),
    ],
  },
  {
    name: 'D3. Typed "yes" to other colours relaxes colour only, never fuel or budget',
    turns: [
      'I want a diesel sedan in pink, my budget is ₹10 lakh.',
      "Yes, I'm flexible.",
      'Mostly highway trips. Mileage matters a lot.',
    ],
    check: ([first, second, third]) => [
      ...asksWithButtons(first, 'turn 1', /color_flex/),
      ...(profileOf(second).color_flex === 'any' ? [] : ['turn 2: colour not flexible']),
      ...(JSON.stringify(profileOf(second).fuel) === '["Diesel"]' ? [] : ['turn 2: fuel changed']),
      ...(profileOf(second).max_budget_inr === 1_000_000 ? [] : ['turn 2: budget changed']),
      ...[second, third].flatMap((r, i) => [
        ...searchesKeep(r, `turn ${i + 2}`, 'diesel', (f) => /diesel/i.test(f.fuel_type ?? '')),
        ...within(
          r,
          `turn ${i + 2}`,
          'diesel sedans within ₹10 lakh',
          (car) => isSedanUnder10(car) && car.fuel_type === 'Diesel',
        ),
      ]),
    ],
  },
  {
    name: 'D4. SUV with a budget, no fuel preference → usage, then fuel, never re-asked',
    turns: ["I'm looking for an SUV under ₹15 lakh.", 'Mostly highway trips with the family.'],
    check: ([first, second]) => [
      ...asksWithButtons(first, 'turn 1', /usage/),
      ...asksWithButtons(second, 'turn 2'),
      ...(/usage|budget|body_type/.test(second.response.quick_replies[0]?.slot ?? '')
        ? ['turn 2: re-asked something already answered']
        : []),
      ...(profileOf(second).usage === 'highway' || profileOf(second).usage === 'family'
        ? []
        : [`turn 2: usage recorded as ${profileOf(second).usage}`]),
    ],
  },
  {
    name: 'D5. Family car with seating needs → seats kept as a hard requirement',
    turns: [
      'We are a family of six and need a car under ₹12 lakh.',
      'Mostly city driving. Petrol or CNG, and mileage matters a lot. Please show me options.',
    ],
    check: ([first, second]) => [
      ...asksWithButtons(first, 'turn 1'),
      ...(profileOf(second).seats_min === 6 ? [] : [`seats_min is ${profileOf(second).seats_min}`]),
      ...(carIds(second).length ? [] : ['turn 2: no cars after asking to see options']),
      ...within(
        second,
        'turn 2',
        '6+ seats within ₹12 lakh',
        (car) => (car.seating_capacity ?? 0) >= 6 && (car.price_inr ?? 0) <= 1_200_000,
      ),
    ],
  },
  {
    name: 'D6. Automatic with a mileage priority, everything given → recommends at once',
    turns: [
      'I want an automatic compact SUV under ₹10 lakh for my daily city commute. Mileage matters most; petrol is fine.',
    ],
    check: ([r]) => [
      ...(carIds(r).length ? [] : ['showed no cars although every requirement was given']),
      ...within(
        r,
        'turn 1',
        'automatic within ₹10 lakh',
        (car) => car.transmission === 'Automatic' && (car.price_inr ?? 0) <= 1_000_000,
      ),
      ...(carSearches(r).length ? [] : ['did not search']),
    ],
  },
  {
    name: 'D7. Complete requirements in the first message → relevant retrieval, no questions',
    turns: [
      'I need a petrol automatic sedan under ₹12 lakh for city and highway driving; balanced mileage and performance is fine.',
    ],
    check: ([r]) => [
      ...(carSearches(r).length ? [] : ['did not search']),
      ...(carIds(r).length ? [] : ['showed no cars']),
      ...within(
        r,
        'turn 1',
        'petrol automatic sedans within ₹12 lakh',
        (car) =>
          car.body_type === 'Sedan' &&
          car.fuel_type === 'Petrol' &&
          car.transmission === 'Automatic' &&
          (car.price_inr ?? 0) <= 1_200_000,
      ),
      ...(r.response.quick_replies.length ? ['asked a discovery question anyway'] : []),
    ],
  },
  {
    name: 'D8. Budget change → new maximum applied, other requirements kept',
    turns: [
      'Diesel SUV under ₹15 lakh for frequent highway trips, balanced mileage and performance. Show me what fits.',
      'Actually my budget is only ₹14 lakh.',
    ],
    check: ([first, second]) => [
      ...(carIds(first).length ? [] : ['turn 1: no cars']),
      ...(profileOf(second).max_budget_inr === 1_400_000 ? [] : ['turn 2: budget not updated']),
      ...searchesKeep(second, 'turn 2', '₹14 lakh', budgetKept(1_400_000)),
      ...searchesKeep(second, 'turn 2', 'diesel', (f) => /diesel/i.test(f.fuel_type ?? '')),
      ...within(
        second,
        'turn 2',
        'diesel SUVs within ₹14 lakh',
        (car) =>
          car.fuel_type === 'Diesel' &&
          /suv/i.test(car.body_type ?? '') &&
          (car.price_inr ?? 0) <= 1_400_000,
      ),
      ...(second.response.quick_replies.length ? ['turn 2: asked a discovery question'] : []),
    ],
  },
  {
    name: 'D9. Fuel change → new fuel applied, budget and body type kept',
    turns: [
      'Petrol sedan under ₹10 lakh for daily city commuting, mileage matters a lot, manual is fine. Show me.',
      "Actually, I'd prefer CNG.",
    ],
    check: ([first, second]) => [
      ...within(
        first,
        'turn 1',
        'petrol sedans within ₹10 lakh',
        (car) => isSedanUnder10(car) && car.fuel_type === 'Petrol',
      ),
      ...(JSON.stringify(profileOf(second).fuel) === '["CNG"]' ? [] : ['turn 2: fuel not CNG']),
      ...(profileOf(second).max_budget_inr === 1_000_000 ? [] : ['turn 2: budget changed']),
      ...within(
        second,
        'turn 2',
        'CNG sedans within ₹10 lakh',
        (car) => isSedanUnder10(car) && car.fuel_type === 'CNG',
      ),
      ...(carIds(second).length ? [] : ['turn 2: did not show the CNG sedan']),
    ],
  },
  {
    name: 'D10. Insists on an exact combination nothing matches → no cards, nothing relaxed',
    turns: [
      'I only want a diesel automatic sedan under ₹8 lakh, nothing else. Show me what you have.',
      'No, I want exactly that.',
    ],
    check: ([first, second]) => [
      ...noCards(first, 'turn 1'),
      ...(mentions(first, ADMITS_NONE) ? [] : ['turn 1: did not say plainly nothing matches']),
      ...noCards(second, 'turn 2'),
      ...(profileOf(second).keep_exact ? [] : ['turn 2: insistence not recorded']),
      ...(second.response.quick_replies.length ? ['turn 2: kept offering to relax'] : []),
      ...[first, second].flatMap((r, i) =>
        searchesKeep(r, `turn ${i + 1}`, 'the ₹8 lakh budget', budgetKept(800_000)),
      ),
    ],
  },
  {
    name: 'D11. Asks to see cars immediately → shown, within the known constraints',
    turns: ['Just show me some SUVs under ₹15 lakh.'],
    check: ([r]) => [
      ...(carIds(r).length ? [] : ['showed no cars']),
      ...within(
        r,
        'turn 1',
        'SUVs within ₹15 lakh',
        (car) => /suv/i.test(car.body_type ?? '') && (car.price_inr ?? 0) <= 1_500_000,
      ),
      ...(r.response.quick_replies.length ? ['added quick replies while showing cars'] : []),
    ],
  },
  {
    name: 'D12. Factual question about a car already shown → answered, no new cards',
    history: [
      {role: 'user', content: 'Diesel SUV under ₹15 lakh for highway drives. Show me options.'},
      shown('Two good fits for your highway trips:', ['CAR-CRETA', 'CAR-SELTOS']),
    ],
    turns: ['Is the Creta an automatic?'],
    check: ([r]) => [
      ...(carIds(r).some((id) => id !== 'CAR-CRETA') ? [`showed other cars: ${carIds(r)}`] : []),
      ...(mentions(r, /automatic/i) ? [] : ['did not answer about the gearbox']),
      ...(mentions(r, /\byes\b|it is|it's|comes with/i) ? [] : ['did not answer yes']),
    ],
  },
];

/** Plain statements that nothing in stock matches. */
const ADMITS_NONE =
  /\b(don['’]t|do not|doesn['’]t|does not|can['’]t|cannot|couldn['’]t|could not)\b[^.?!]{0,40}\b(have|see|find|stock|carry|offer)|\bno\b[^.?!]{0,40}\b(available|in stock|matches?|options?|sedans?|cars?)\b|(isn['’]t|aren['’]t|is not|are not|none)\b[^.?!]{0,60}\b(available|in stock|in our)|\bnot\s+(available|in stock|currently)|\bnone\b/i;

SCENARIOS.push(...DISCOVERY_SCENARIOS);

// --- Run ---------------------------------------------------------------------

async function runScenario(
  scenario: Scenario,
): Promise<{results: TurnResult[]; problems: string[]}> {
  const {store, calls} = await createStore();
  const history: Turn[] = [...(scenario.history ?? [])];
  const results: TurnResult[] = [];
  // As the app does: the previous reply's profile goes back with the next message
  // (none for a conversation that started before this turn, like an older app).
  let profile: ChatResponse['buyer_profile'] | undefined;
  for (const turn of scenario.turns) {
    let message: string;
    let selection: Selection | undefined;
    if (typeof turn === 'string') message = turn;
    else {
      const option = results
        .at(-1)
        ?.response.quick_replies.find((reply) => turn.click.test(reply.label));
      if (!option) {
        const offered = results.at(-1)?.response.quick_replies.map((reply) => reply.label);
        return {
          results,
          problems: [
            `no quick reply matching ${turn.click} (offered: ${offered?.join(' | ') || 'none'})`,
          ],
        };
      }
      message = option.label;
      selection = {slot: option.slot, value: option.value};
    }
    calls.length = 0;
    const response = await answerChat(
      {
        message,
        history,
        ...(profile ? {buyer_profile: profile} : {}),
        ...(selection ? {selection} : {}),
      },
      {
        complete: openRouter.complete,
        embed: openRouter.embed,
        extractProfile,
        store,
        now: () => NOW,
      },
    );
    profile = response.buyer_profile;
    results.push({sent: message, response, calls: [...calls]});
    history.push({role: 'user', content: message}, assistantTurn(response));
    // The app adds the same note when it opens its booking panel.
    if (response.booking_action) {
      history.push({
        role: 'assistant',
        content: `[Booking panel shown: ${response.booking_action.type}]`,
      });
    }
  }
  return {results, problems: scenario.check(results)};
}

const only = process.env.ONLY?.trim().toLowerCase();
const selected = only ? SCENARIOS.filter((s) => s.name.toLowerCase().includes(only)) : SCENARIOS;
let failures = 0;
for (const scenario of selected) {
  for (let run = 1; run <= REPEAT; run += 1) {
    let outcome: Awaited<ReturnType<typeof runScenario>>;
    try {
      outcome = await runScenario(scenario);
    } catch (error) {
      failures += 1;
      process.stdout.write(
        `\nFAIL ${scenario.name}\n  error: ${error instanceof Error ? error.message : String(error)}\n`,
      );
      continue;
    }
    const {results, problems} = outcome;
    if (problems.length) failures += 1;
    process.stdout.write(
      `\n${problems.length ? 'FAIL' : 'PASS'} ${scenario.name}${REPEAT > 1 ? ` (run ${run})` : ''}\n`,
    );
    for (const [index, result] of results.entries()) {
      const tools = result.calls
        .map((c) => (c.filters ? `${c.fn} ${JSON.stringify(c.filters)}` : c.fn))
        .join(' | ');
      const tapped = typeof scenario.turns[index] === 'string' ? '' : '[tap] ';
      process.stdout.write(`  > ${tapped}${result.sent}\n`);
      process.stdout.write(`  tools: ${tools || 'none'}\n`);
      process.stdout.write(`  cards: ${carIds(result).join(', ') || 'none'}\n`);
      process.stdout.write(`  rizz: ${result.response.reply.replace(/\n+/g, ' / ')}\n`);
      process.stdout.write(`  profile: ${JSON.stringify(result.response.buyer_profile)}\n`);
      const gate = result.response.discovery;
      if (gate)
        process.stdout.write(
          `  gate: ${gate.status}, ${gate.matching} matching, missing [${gate.missing.join(', ')}]\n`,
        );
      if (result.response.quick_replies.length)
        process.stdout.write(
          `  buttons: ${result.response.quick_replies.map((reply) => reply.label).join(' | ')}\n`,
        );
      if (result.response.citations.length)
        process.stdout.write(
          `  cites: ${result.response.citations.map((c) => c.title).join('; ')}\n`,
        );
    }
    for (const problem of problems) process.stdout.write(`  ✗ ${problem}\n`);
  }
}
const total = selected.length * REPEAT;
process.stdout.write(`\n${total - failures}/${total} scenario runs passed\n`);
process.exit(failures ? 1 : 0);
