/**
 * End-to-end check of Rizz's in-chat sign-in, booking and booking management,
 * in a real browser against a mocked Supabase (Auth, PostgREST with RLS-style
 * filtering by the JWT's user, the availability RPC, and the chat Edge
 * Function). Every request is captured, so the test also proves no password
 * reaches the chat function or the model, and no phone number is asked for
 * or sent anywhere.
 *
 * Not part of `npm test` (it needs Playwright and a running dev server):
 *   VITE_SUPABASE_URL=http://mock-supabase.test \
 *   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npx vite --port 3100
 *   node tests/e2e/chatBooking.e2e.cjs http://127.0.0.1:3100 [screenshot-dir]
 */
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const APP = process.argv[2] ?? 'http://127.0.0.1:3100';
const SHOTS = process.argv[3];
const SUPABASE = 'http://mock-supabase.test';
const EMAIL = 'asha@example.com';
const PASSWORD = 'correct-horse-42';
const WRONG_PASSWORD = 'not-my-password-17';
const USER_A = '00000000-0000-0000-0000-00000000000a';
const USER_B = '00000000-0000-0000-0000-00000000000b';

const pad = (n) => String(n).padStart(2, '0');
const dayFromToday = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const TAKEN_DATE = dayFromToday(6);
const NEW_DATE = dayFromToday(9);

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const jwtFor = (sub) =>
  `${b64({alg: 'HS256', typ: 'JWT'})}.${b64({sub, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600})}.c2ln`;
const subOf = (headers) => {
  const token = (headers.authorization ?? '').replace(/^Bearer /, '');
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub ?? null;
  } catch {
    return null; // the publishable key: anon
  }
};

const cars = {
  'CAR-CRETA': {
    id: 'CAR-CRETA',
    make: 'Hyundai',
    model: 'Creta',
    variant: 'SX',
    year: 2022,
    city: 'Mohali',
    image_url: null,
    price_inr: 1150000,
    fuel_type: 'Petrol',
    transmission: 'Automatic',
    body_type: 'SUV',
    stock_status: 'available',
  },
  'CAR-CITY': {
    id: 'CAR-CITY',
    make: 'Honda',
    model: 'City',
    variant: 'V',
    year: 2021,
    city: 'Chandigarh',
    image_url: null,
    price_inr: 950000,
    fuel_type: 'Petrol',
    transmission: 'Manual',
    body_type: 'Sedan',
    stock_status: 'available',
  },
};
const row = (booking_id, user_id, car_id, offset, showroom_city) => ({
  booking_id,
  user_id,
  car_id,
  preferred_date: dayFromToday(offset),
  status: 'confirmed',
  created_at: '2026-12-01T10:00:00Z',
  customer_name: user_id === USER_A ? 'Asha' : 'Bala',
  customer_phone: user_id === USER_A ? '9876543210' : '9123456780',
  showroom_city,
});
const bookings = [
  row('b-a-creta', USER_A, 'CAR-CRETA', 3, 'Mohali'),
  row('b-a-city', USER_A, 'CAR-CITY', 5, 'Chandigarh'),
  row('b-b-city', USER_B, 'CAR-CITY', 7, 'Chandigarh'),
];

const requests = []; // {method, path, headers, body}
const chatReplies = [
  [
    /book a test drive/i,
    {
      lead_text: 'Great choice, let us get the Creta booked.',
      cars: [{id: 'CAR-CRETA'}],
      booking_action: {type: 'book', car_id: 'CAR-CRETA'},
    },
  ],
  [
    /reschedule/i,
    {
      lead_text: 'Sure, let me pull up your test drives.',
      cars: [],
      booking_action: {type: 'reschedule'},
    },
  ],
  [
    /cancel/i,
    {
      lead_text: "Sure, let's find the test drive to cancel.",
      cars: [],
      booking_action: {type: 'cancel', booking_hint: 'City'},
    },
  ],
  [
    /when|show|my test drives/i,
    {lead_text: 'Here are your test drives.', cars: [], booking_action: {type: 'view'}},
  ],
];

/** PostgREST `col=eq.value` filters from a query string. */
const eqFilters = (url) =>
  [...url.searchParams].filter(([, v]) => v.startsWith('eq.')).map(([k, v]) => [k, v.slice(3)]);

async function handle(route) {
  const request = route.request();
  const url = new URL(request.url());
  const headers = request.headers();
  const body = request.postData() ?? '';
  requests.push({method: request.method(), path: url.pathname + url.search, headers, body});
  const json = (status, data, extra = {}) =>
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

  if (url.pathname === '/auth/v1/token') {
    const {email, password} = JSON.parse(body);
    if (email !== EMAIL || password !== PASSWORD) {
      return json(400, {
        code: 400,
        error_code: 'invalid_credentials',
        msg: 'Invalid login credentials',
      });
    }
    const user = {
      id: USER_A,
      aud: 'authenticated',
      role: 'authenticated',
      email: EMAIL,
      app_metadata: {provider: 'email'},
      user_metadata: {name: 'Asha'},
      identities: [{}],
      created_at: '2026-11-01T00:00:00Z',
    };
    return json(200, {
      access_token: jwtFor(USER_A),
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: 'refresh',
      user,
    });
  }
  if (url.pathname.startsWith('/auth/v1/')) return json(200, {});

  if (url.pathname === '/rest/v1/bookings') {
    const sub = subOf(headers);
    // RLS: only the JWT user's rows exist for them.
    let rows = bookings.filter((b) => sub && b.user_id === sub);
    for (const [column, value] of eqFilters(url))
      rows = rows.filter((b) => String(b[column]) === value);
    if (request.method() === 'POST') {
      // RLS: a booking is created only for the JWT's own user.
      const input = JSON.parse(body);
      if (!sub || input.user_id !== sub) return json(403, {code: '42501', message: 'RLS'});
      const created = {
        booking_id: `b-new-${bookings.length}`,
        created_at: new Date().toISOString(),
        ...input,
      };
      bookings.push(created);
      rows = [created];
    }
    if (request.method() === 'PATCH') {
      const changes = JSON.parse(body);
      for (const b of rows) Object.assign(b, changes);
    }
    const single = (headers.accept ?? '').includes('vnd.pgrst.object');
    if (single)
      return rows.length ? json(200, rows[0]) : json(406, {code: 'PGRST116', message: 'no rows'});
    return json(200, rows, {'content-range': `0-${Math.max(rows.length - 1, 0)}/${rows.length}`});
  }
  if (url.pathname === '/rest/v1/cars') {
    const ids = (url.searchParams.get('id') ?? '')
      .replace(/^in\.\(|\)$/g, '')
      .split(',')
      .filter(Boolean);
    const rows = ids.map((id) => cars[id.replace(/"/g, '')]).filter(Boolean);
    return json(200, rows, {'content-range': `0-${Math.max(rows.length - 1, 0)}/${rows.length}`});
  }
  if (url.pathname === '/rest/v1/rpc/test_drive_availability') {
    if (!subOf(headers))
      return json(401, {code: '42501', message: 'Sign in to check test-drive dates.'});
    const {p_date} = JSON.parse(body);
    return json(200, p_date === TAKEN_DATE ? 'slot_taken' : 'available');
  }
  if (url.pathname === '/functions/v1/chat') {
    const {message} = JSON.parse(body);
    const reply = chatReplies.find(([pattern]) => pattern.test(message))?.[1] ?? {
      lead_text: 'Hello!',
      cars: [],
    };
    return json(200, {follow_up: '', citations: [], router: [], booking_action: null, ...reply});
  }
  return json(200, []);
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: {width: 400, height: 860},
    deviceScaleFactor: SHOTS ? 2 : 1,
  });
  const consoleErrors = [];
  page.on('pageerror', (error) => consoleErrors.push(String(error)));
  await page.route(`${SUPABASE}/**`, handle);
  await page.addInitScript(() => localStorage.setItem('tricity-rizz-guide-seen-v1', '1'));
  await page.goto(APP);
  await page
    .getByRole('navigation', {name: 'Primary navigation'})
    .getByRole('button', {name: 'Rizz AI'})
    .click();
  const shot = async (name) => SHOTS && page.screenshot({path: `${SHOTS}/${name}.png`});
  const ask = async (text) => {
    await page.getByPlaceholder('Ask Rizz AI anything').fill(text);
    await page.getByRole('button', {name: 'Send message'}).click();
  };
  const passed = [];
  const ok = (label) => (passed.push(label), process.stdout.write(`ok - ${label}\n`));

  // 12. Profile sign-in still works with email and password; then sign out.
  await page
    .getByRole('navigation', {name: 'Primary navigation'})
    .getByRole('button', {name: 'Explore'})
    .click();
  await page.getByRole('button', {name: 'Profile, sign in'}).click();
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByRole('button', {name: 'Continue with email'}).click();
  await page.locator('#profile-password').fill(PASSWORD);
  await page.getByRole('button', {name: 'Continue', exact: true}).click();
  await page.getByText('Welcome back, Asha').waitFor();
  await page.getByRole('button', {name: 'Profile, signed in'}).click();
  await page.getByRole('button', {name: 'Sign out'}).click();
  await page.getByRole('button', {name: 'Profile, sign in'}).waitFor();
  ok('profile: email + password sign-in works; signed out again');
  await page
    .getByRole('navigation', {name: 'Primary navigation'})
    .getByRole('button', {name: 'Rizz AI'})
    .click();

  // 1-3. Guest asks to reschedule: sign-in appears inside the chat, with the
  // account email known and read-only; only the password is asked for.
  await ask('I want to reschedule my test drive.');
  await page.getByText('Sure, let me pull up your test drives.').waitFor();
  const form = page.getByRole('form', {name: 'Sign in to continue'});
  await form.waitFor();
  const shownEmail = form.getByLabel('Account email');
  assert.equal(await shownEmail.inputValue(), EMAIL);
  assert.equal(await shownEmail.getAttribute('readonly'), '');
  const editable = form.locator('input:not([readonly])');
  assert.equal(await editable.count(), 1);
  assert.equal(await editable.getAttribute('type'), 'password');
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.equal(requests.filter((r) => r.path.startsWith('/rest/v1/bookings')).length, 0);
  ok('guest: in-chat sign-in shows the account email read-only and asks only for the password');
  await shot('1-sign-in');

  // 5. Wrong password: error shown, password field cleared, still signed out.
  await form.getByLabel('Password', {exact: true}).fill(WRONG_PASSWORD);
  await form.getByRole('button', {name: 'Continue'}).click();
  await page.getByText('Incorrect email or password. Please try again.').waitFor();
  assert.equal(await form.getByLabel('Password', {exact: true}).inputValue(), '');
  assert.equal(requests.filter((r) => r.path.startsWith('/rest/v1/bookings')).length, 0);
  ok('wrong password: error shown, password field cleared, no bookings fetched');
  await shot('2-wrong-password');

  // Correct password: signInWithPassword, then the customer's own bookings.
  await form.getByLabel('Password', {exact: true}).fill(PASSWORD);
  await form.getByRole('button', {name: 'Continue'}).click();
  await page.getByText('Which test drive would you like to move?').waitFor();
  const tokenCalls = requests.filter((r) => r.path.startsWith('/auth/v1/token'));
  // Profile sign-in, the wrong password, the right one: all email + password.
  assert.deepEqual(
    tokenCalls.map((r) => r.path),
    Array(3).fill('/auth/v1/token?grant_type=password'),
  );
  for (const call of tokenCalls) {
    const sent = JSON.parse(call.body);
    assert.equal(sent.email, EMAIL);
    assert.ok(!('phone' in sent));
  }
  assert.equal(requests.filter((r) => r.path.startsWith('/auth/v1/signup')).length, 0);
  ok('right password: signed in with signInWithPassword (never sign-up)');

  // 1 & 4. Own bookings only: B's booking never appears, and the query is scoped to A.
  const list = page.getByRole('region', {name: 'Which test drive would you like to move?'});
  assert.equal(await list.getByRole('button').count(), 2);
  const bookingQuery = requests.find(
    (r) => r.method === 'GET' && r.path.startsWith('/rest/v1/bookings'),
  );
  assert.match(bookingQuery.path, new RegExp(`user_id=eq.${USER_A}`));
  assert.equal(subOf(bookingQuery.headers), USER_A);
  ok("signed in: lists only the customer's own 2 bookings (user_id from the verified session)");
  await shot('3-pick-booking');

  // 5. Reschedule: pick, date, availability (taken, then free), confirm, done.
  await list.getByRole('button', {name: /Hyundai Creta/}).click();
  await page.getByText('When would you like to come in instead?').waitFor();
  await page.getByLabel('New date').fill(TAKEN_DATE);
  await page.getByRole('button', {name: 'Check availability'}).click();
  await page
    .getByText('That day is already booked for this car. Please pick another date.')
    .waitFor();
  assert.equal(requests.filter((r) => r.method === 'PATCH').length, 0);
  ok('availability: a taken day is refused before anything changes');
  await page.getByLabel('New date').fill(NEW_DATE);
  await page.getByRole('radio', {name: 'Panchkula'}).click();
  await page.getByRole('button', {name: 'Check availability'}).click();
  await page.getByRole('button', {name: 'Yes, reschedule'}).waitFor();
  assert.equal(requests.filter((r) => r.method === 'PATCH').length, 0);
  ok('reschedule: asks for explicit confirmation before changing anything');
  await shot('4-confirm-reschedule');
  await page.getByRole('button', {name: 'Yes, reschedule'}).click();
  await page.getByText(/^Done\. Your Hyundai Creta test drive is now on /).waitFor();
  const patch = requests.find((r) => r.method === 'PATCH');
  assert.deepEqual(JSON.parse(patch.body), {preferred_date: NEW_DATE, showroom_city: 'Panchkula'});
  assert.match(patch.path, /booking_id=eq\.b-a-creta/);
  assert.match(patch.path, new RegExp(`user_id=eq\\.${USER_A}`));
  assert.match(patch.path, /status=eq\.confirmed/);
  assert.equal(subOf(patch.headers), USER_A);
  assert.equal(bookings.find((b) => b.booking_id === 'b-a-creta').preferred_date, NEW_DATE);
  ok('reschedule: only date + showroom sent, scoped to own confirmed booking, with the user JWT');
  await shot('5-rescheduled');

  // 8 & 6. Already signed in: cancelling asks for no password; confirm; record kept.
  const tokenCallsBefore = requests.filter((r) => r.path.startsWith('/auth/v1/token')).length;
  await ask('Please cancel my City test drive');
  await page.getByText(/^Cancel your Honda City test drive on /).waitFor();
  assert.equal(await page.locator('input[type="password"]').count(), 0);
  ok('already signed in: no password asked again; the hinted booking is picked');
  await shot('6-confirm-cancel');
  await page.getByRole('button', {name: 'Yes, cancel it'}).click();
  await page.getByText(/^Your Honda City test drive on .* is cancelled\.$/).waitFor();
  const cancelPatch = requests.filter((r) => r.method === 'PATCH').at(-1);
  assert.deepEqual(JSON.parse(cancelPatch.body), {status: 'cancelled'});
  assert.match(cancelPatch.path, /booking_id=eq\.b-a-city.*status=eq\.confirmed/);
  assert.equal(bookings.find((b) => b.booking_id === 'b-a-city').status, 'cancelled');
  assert.equal(bookings.find((b) => b.booking_id === 'b-b-city').status, 'confirmed');
  assert.equal(
    requests.filter((r) => r.path.startsWith('/auth/v1/token')).length,
    tokenCallsBefore,
  );
  ok('cancel: status cancelled after confirmation; other customer untouched');

  // View.
  await ask('When are my test drives?');
  const view = page.getByRole('region', {name: 'Your test drives'});
  await view.waitFor();
  assert.equal(await view.getByRole('listitem').count(), 2);
  ok('view: shows own bookings with their status');
  await shot('7-view');

  // No password anywhere in what was sent to the chat function (and so to the model).
  const chatCalls = requests.filter((r) => r.path === '/functions/v1/chat');
  assert.ok(chatCalls.length >= 3);
  for (const call of requests.filter((r) => !r.path.startsWith('/auth/v1/token'))) {
    assert.ok(
      !call.body.includes(PASSWORD) && !call.body.includes(WRONG_PASSWORD),
      `password leaked to ${call.path}`,
    );
  }
  const history = JSON.parse(chatCalls.at(-1).body)
    .history.map((turn) => turn.content)
    .join('\n');
  assert.match(history, /\[Booking panel shown: reschedule\]/);
  assert.ok(!/b-a-|9876543210|phone/i.test(history));
  ok(
    'privacy: passwords only ever sent to /auth/v1/token; chat history has no booking ids or phone numbers',
  );

  // Password not left in the page or browser storage (only the account email is remembered).
  const stored = await page.evaluate(() => JSON.stringify({...localStorage, ...sessionStorage}));
  assert.ok(!stored.includes(PASSWORD) && !stored.includes(WRONG_PASSWORD));
  assert.equal(await page.evaluate(() => localStorage.getItem('tricity-account-email-v1')), EMAIL);
  assert.equal(await page.locator('input[type="password"]').count(), 0);
  ok('no password in local/session storage or left in any field');

  // --- A new device: no account known, booking a car from the chat --------------
  const fresh = await browser.newPage({
    viewport: {width: 400, height: 860},
    deviceScaleFactor: SHOTS ? 2 : 1,
  });
  fresh.on('pageerror', (error) => consoleErrors.push(String(error)));
  await fresh.route(`${SUPABASE}/**`, handle);
  await fresh.addInitScript(() => localStorage.setItem('tricity-rizz-guide-seen-v1', '1'));
  await fresh.goto(APP);
  await fresh
    .getByRole('navigation', {name: 'Primary navigation'})
    .getByRole('button', {name: 'Rizz AI'})
    .click();
  await fresh.getByPlaceholder('Ask Rizz AI anything').fill('Book a test drive for the Creta');
  await fresh.getByRole('button', {name: 'Send message'}).click();
  await fresh.getByText('Great choice, let us get the Creta booked.').waitFor();
  const bookForm = fresh.getByRole('form', {name: 'Sign in to continue'});
  await bookForm.waitFor();
  assert.equal(await bookForm.getByLabel('Account email').count(), 0);
  assert.equal(await bookForm.getByLabel('Email', {exact: true}).inputValue(), '');
  ok('new device: no email is invented; the customer types it once');

  // 6. A phone number is refused as an identifier, before Supabase Auth is called.
  const tokenBefore = requests.filter((r) => r.path.startsWith('/auth/v1/token')).length;
  await bookForm.getByLabel('Email', {exact: true}).fill('98765 43210');
  await bookForm.getByLabel('Password', {exact: true}).fill(PASSWORD);
  await bookForm.getByRole('button', {name: 'Continue'}).click();
  await fresh
    .getByText("Phone numbers can't be used to sign in. Use the email address on your account.")
    .waitFor();
  assert.equal(await bookForm.getByLabel('Password', {exact: true}).inputValue(), '');
  assert.equal(requests.filter((r) => r.path.startsWith('/auth/v1/token')).length, tokenBefore);
  ok('phone number: refused as a sign-in identifier; nothing sent to Supabase Auth');
  if (SHOTS) await fresh.screenshot({path: `${SHOTS}/8-phone-refused.png`});

  // 4 & 9. Correct email + password: the pending booking continues (booking form opens).
  await bookForm.getByLabel('Email', {exact: true}).fill(EMAIL);
  await bookForm.getByLabel('Password', {exact: true}).fill(PASSWORD);
  await bookForm.getByRole('button', {name: 'Continue'}).click();
  const sheet = fresh.getByRole('dialog', {name: 'Book a test drive'});
  await sheet.waitFor();
  await sheet.getByText('Hyundai Creta').first().waitFor();
  ok('signed in: the pending booking continues straight into the Creta booking form');

  // 7. No phone number anywhere in the booking journey.
  assert.equal(await sheet.locator('input[type="tel"], input[name="tel"]').count(), 0);
  assert.equal(await sheet.getByText(/phone/i).count(), 0);
  assert.equal(await sheet.getByText(/call you/i).count(), 0);
  ok('booking form: no phone number field, label or promise of a call');
  if (SHOTS) await fresh.screenshot({path: `${SHOTS}/9-booking-form.png`});

  // 8 & 10. Booked without a phone number, for the signed-in account only.
  await sheet.getByRole('button', {name: 'Confirm test drive'}).click();
  await fresh.getByText(/^Test drive booked for /).waitFor();
  const insert = requests.find(
    (r) => r.method === 'POST' && r.path.startsWith('/rest/v1/bookings'),
  );
  const inserted = JSON.parse(insert.body);
  assert.equal(inserted.user_id, USER_A);
  assert.equal(subOf(insert.headers), USER_A);
  assert.ok(!('customer_phone' in inserted));
  assert.doesNotMatch(insert.path, /phone/);
  assert.equal(bookings.at(-1).user_id, USER_A);
  ok('book: created for the verified user with no phone number in the payload or select');

  // No password or phone number in anything sent outside Supabase Auth.
  for (const call of requests.filter((r) => !r.path.startsWith('/auth/v1/token'))) {
    assert.ok(!call.body.includes(PASSWORD), `password leaked to ${call.path}`);
    if (call.method !== 'GET') assert.ok(!/customer_phone/.test(call.body), call.path);
  }
  const freshStored = await fresh.evaluate(() =>
    JSON.stringify({...localStorage, ...sessionStorage}),
  );
  assert.ok(!freshStored.includes(PASSWORD));
  ok('privacy: no password in requests or storage on the new device either');

  assert.deepEqual(consoleErrors, []);
  await browser.close();
  process.stdout.write(`${passed.length} checks passed\n`);
}

main().catch((error) => {
  process.stderr.write(`${error?.stack ?? error}\n`);
  process.exit(1);
});
