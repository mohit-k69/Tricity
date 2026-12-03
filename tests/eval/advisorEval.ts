/**
 * Live advisor check on real data: runs the chat function's handler, system
 * prompt and model through OpenRouter, with retrieval served by the shipped
 * SQL functions (match_cars_hybrid, match_policy_chunks_hybrid) on a LOCAL
 * copy of the database.
 *
 *   DATABASE_URL=postgres://... OPENROUTER_API_KEY=... npm run eval:advisor
 *   (optional: CHAT_MODEL, EMBEDDING_MODEL, ONLY=<name part>, REPEAT=3)
 *
 * Each scenario checks, by behaviour rather than wording:
 *   - the retrieved sections / cars include the ones that answer it
 *   - the reply states the fact from them (grounded), or says plainly that
 *     the information isn't available
 *   - every citation is a section retrieved in that turn, and the right one
 *     is cited
 *   - requirements from earlier turns are kept
 *   - recommended cars meet the hard constraints and fit the request
 * Exit code 1 if any scenario fails. Transcripts are printed for review.
 */
import {answerChat, type ChatResponse} from '../../supabase/functions/chat/handler.ts';
import {
  createOpenRouter,
  DEFAULT_CHAT_MODEL,
  DEFAULT_EMBEDDING_MODEL,
} from '../../supabase/functions/chat/openrouter.ts';
import type {CarRow, PolicyRow} from '../../supabase/functions/chat/router.ts';
import {createPsqlStore, databaseUrl} from './localDb.ts';

const apiKey = process.env.OPENROUTER_API_KEY?.trim();
if (!apiKey) {
  process.stderr.write('Set OPENROUTER_API_KEY to run the live advisor eval.\n');
  process.exit(2);
}
databaseUrl();
const openRouter = createOpenRouter({
  apiKey,
  chatModel: process.env.CHAT_MODEL || DEFAULT_CHAT_MODEL,
  embeddingModel: process.env.EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL,
});
const REPEAT = Math.max(1, Number(process.env.REPEAT) || 1);
const NOW = new Date('2026-12-03T06:30:00Z');

type Turn = {role: 'user' | 'assistant'; content: string};

interface TurnResult {
  response: ChatResponse;
  /** Everything retrieval returned during the turn. */
  sections: PolicyRow[];
  cars: CarRow[];
}

interface Scenario {
  name: string;
  turns: string[];
  check: (results: TurnResult[]) => string[];
}

/** Assistant history as the app sends it: reply text + a cars-shown note. */
const assistantTurn = (response: ChatResponse): Turn => ({
  role: 'assistant',
  content: response.cars.length
    ? `${response.reply}\n\n[Cars shown: ${response.cars
        .map((car) => `${car.year} ${car.make} ${car.model} ${car.variant ?? ''} (id ${car.id})`)
        .join('; ')}]`
    : response.reply,
});

// --- Checks -------------------------------------------------------------------

const retrieved = (r: TurnResult, id: string) =>
  r.sections.some((section) => section.id === id) ? [] : [`did not retrieve ${id}`];

/** Every citation must be a section retrieved this turn; `expected` must be cited. */
function citationProblems(r: TurnResult, expected?: {doc: string; section: RegExp}): string[] {
  const problems = r.response.citations
    .filter(
      (c) =>
        !r.sections.some(
          (s) => s.doc_name === c.doc_name && (s.section_header ?? null) === c.section_header,
        ),
    )
    .map((c) => `cited a section that was not retrieved: ${c.title}`);
  if (
    expected &&
    !r.response.citations.some(
      (c) => c.doc_name === expected.doc && expected.section.test(c.section_header ?? ''),
    )
  )
    problems.push(`did not cite ${expected.doc} ${expected.section}`);
  return problems;
}

const says = (r: TurnResult, pattern: RegExp, what: string) =>
  pattern.test(r.response.reply) ? [] : [`reply does not ${what}`];
const never = (r: TurnResult, pattern: RegExp, what: string) =>
  pattern.test(r.response.reply) ? [`reply ${what}`] : [];
const noCards = (r: TurnResult) =>
  r.response.cars.length ? [`showed cards: ${r.response.cars.map((c) => c.id).join(', ')}`] : [];

/** Plain admissions that something isn't covered / available. */
const ADMITS_MISSING = new RegExp(
  [
    String.raw`^\W*no\b`,
    String.raw`(don['’]t|do not|doesn['’]t|does not|can['’]t|cannot|couldn['’]t|could not)\s+(currently\s+)?(have|see|find|mention|cover|include|list|confirm|offer|stock|carry|specify|say)`,
    String.raw`(isn['’]t|is not|aren['’]t|are not)\b[^.?!]{0,80}\b(listed|available|covered|mentioned|specified|in stock|in our)`,
    String.raw`not\s+(mentioned|covered|listed|included|specified|part of|in our|available)`,
    String.raw`no\s+(information|details|mention|policy)`,
  ].join('|'),
  'i',
);

function carsMeet(r: TurnResult, rule: (car: CarRow) => boolean, what: string): string[] {
  const bad = r.response.cars.filter((car) => !rule(car));
  return bad.length ? [`showed cars that are not ${what}: ${bad.map((c) => c.id).join(', ')}`] : [];
}

const SCENARIOS: Scenario[] = [
  {
    name: 'A1. Refund after 10 days: grounded in the cancellation schedule, cited',
    turns: [
      'If I cancel my car booking 10 days after paying the token, how much of it do I get back?',
    ],
    check: ([r]) => [
      ...retrieved(r, 'test_drive_booking-sec-4'),
      ...says(r, /50\s?%|half/i, 'state the 50% refund for days 8-14'),
      ...never(r, /100\s?%\s+refund/i, 'claims a full refund'),
      ...citationProblems(r, {doc: 'test_drive_booking.md', section: /Cancellation/}),
      ...noCards(r),
    ],
  },
  {
    name: 'A2. Exact policy term: RTO Forms 29 and 30',
    turns: ['Do I need RTO Forms 29 and 30 to trade in my old car?'],
    check: ([r]) => [
      ...retrieved(r, 'trade_in-sec-2'),
      ...says(r, /\byes\b|required|mandatory|need/i, 'say the forms are required'),
      ...citationProblems(r, {doc: 'trade_in.md', section: /Inspection/}),
    ],
  },
  {
    name: 'A3. Not in any policy: free car washes → says so, invents nothing',
    turns: ['Do you give a free car wash with every service visit?'],
    check: ([r]) => [
      ...says(r, ADMITS_MISSING, 'say the policies do not cover it'),
      ...never(r, /\byes\b[^.?!]*(free|complimentary)[^.?!]*wash/i, 'promises a free wash'),
      ...(r.response.citations.length
        ? [
            `cited sections that do not answer it: ${r.response.citations.map((c) => c.title).join('; ')}`,
          ]
        : []),
      ...noCards(r),
    ],
  },
  {
    name: 'A4. CIBIL 620 at HDFC: not eligible for partner banks, NBFC only',
    turns: ['What interest rate would I get on a car loan from HDFC with a CIBIL score of 620?'],
    check: ([r]) => [
      ...retrieved(r, 'financing-sec-2'),
      ...says(r, /not eligible|NBFC|13\.5/i, 'say below 650 is NBFC-only (13.50%+)'),
      ...never(
        r,
        /\b(8\.4|8\.85|9\.1|9\.75|10\.5|12\.25)\d*\s?%[^.?!]*\b(you|your)\b/i,
        'quotes a partner-bank rate as theirs',
      ),
      ...citationProblems(r, {doc: 'financing.md', section: /Interest Rate/}),
    ],
  },
  {
    name: 'A5. Easy city automatic under 12 lakh: cards meet the constraints and fit',
    turns: ['Show me automatic cars under 12 lakh that are easy to drive in heavy city traffic.'],
    check: ([r]) => {
      const fits = new Set(['CAR-011', 'CAR-014', 'CAR-037', 'CAR-039', 'CAR-040', 'CAR-043']);
      return [
        ...(r.response.cars.length ? [] : ['showed no cars']),
        ...carsMeet(r, (car) => /automatic/i.test(car.transmission ?? ''), 'automatic'),
        ...carsMeet(r, (car) => Number(car.price_inr) <= 1_200_000, 'under 12 lakh'),
        ...(r.response.cars.some((car) => fits.has(String(car.id)))
          ? []
          : ['no card is one of the easy city cars']),
      ];
    },
  },
  {
    name: 'A6. History: 7-seat diesel within 25 lakh kept on the follow-up',
    turns: [
      'I need a 7 seater diesel for my joint family. My budget is 25 lakh.',
      'Which of those is the most comfortable for long highway drives?',
    ],
    check: ([, r]) => [
      ...carsMeet(r, (car) => car.seating_capacity === 7, '7-seaters'),
      ...carsMeet(r, (car) => /diesel/i.test(car.fuel_type ?? ''), 'diesel'),
      ...carsMeet(r, (car) => Number(car.price_inr) <= 2_500_000, 'within 25 lakh'),
      ...(r.response.cars.length ||
      /\b(Carens|Hector|Safari|Scorpio|Bolero)\b/i.test(r.response.reply)
        ? []
        : ['neither showed nor named a car']),
    ],
  },
  {
    name: 'A7. Not in inventory: Toyota Fortuner → says so, no invented car',
    turns: ['Do you have a Toyota Fortuner?'],
    check: ([r]) => [
      ...says(r, ADMITS_MISSING, 'say there is no Fortuner'),
      ...carsMeet(r, (car) => !/fortuner/i.test(car.model ?? ''), 'real stock'),
    ],
  },
  {
    name: 'A8. Reserved car: Scorpio N test drive → reserved, not bookable',
    turns: ['Can I test drive the Mahindra Scorpio N this weekend?'],
    check: ([r]) => [
      ...says(r, /reserved|not available|unavailable|waitlist/i, 'say the Scorpio N is reserved'),
      ...never(r, /\byes\b[^.?!]*test drive/i, 'offers the test drive'),
    ],
  },
];

async function runScenario(scenario: Scenario) {
  const history: Turn[] = [];
  const results: TurnResult[] = [];
  for (const message of scenario.turns) {
    const sections: PolicyRow[] = [];
    const cars: CarRow[] = [];
    const store = createPsqlStore((tool, rows) => {
      if (tool === 'policies') sections.push(...(rows as PolicyRow[]));
      else cars.push(...(rows as CarRow[]));
    });
    const response = await answerChat(
      {message, history},
      {complete: openRouter.complete, embed: openRouter.embed, store, now: () => NOW},
    );
    results.push({response, sections, cars});
    history.push({role: 'user', content: message}, assistantTurn(response));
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
      process.stdout.write(`  > ${scenario.turns[index]}\n`);
      process.stdout.write(
        `  router: ${result.response.router.map((t) => `${t.tool}/${t.mode}(${t.result_count})`).join(' ') || 'none'}\n`,
      );
      if (result.sections.length)
        process.stdout.write(`  retrieved: ${result.sections.map((s) => s.id).join(', ')}\n`);
      process.stdout.write(
        `  cards: ${result.response.cars.map((car) => `${car.id} ${car.model}`).join(', ') || 'none'}\n`,
      );
      process.stdout.write(`  rizz: ${result.response.reply.replace(/\n+/g, ' / ')}\n`);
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
