import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createAuthService, type AuthClient} from '../src/services/authService.ts';
import {AuthError} from '../src/types/auth.ts';
import {
  initialsFor,
  isValidEmail,
  normalizeName,
  validatePassword,
} from '../src/utils/authValidation.ts';

const USER = {
  id: 'u1',
  email: 'asha@example.com',
  user_metadata: {},
  app_metadata: {provider: 'email'},
  identities: [{}],
};
type FakeUser = typeof USER;
type FakeError = {code?: string; message?: string; status?: number} | null;
type Reply = {data: {user: FakeUser | null; session?: {user: FakeUser} | null}; error: FakeError};
const ok = (user: FakeUser, withSession = true): Reply => ({
  data: {user, session: withSession ? {user} : null},
  error: null,
});
const fail = (error: FakeError): Reply => ({data: {user: null, session: null}, error});
const INVALID = {code: 'invalid_credentials', message: 'Invalid login credentials', status: 400};

function fakeClient(replies: {
  signIn: Reply;
  signUp?: Reply;
  updateUser?: Reply;
  signOut?: {error: FakeError};
  rpc?: {error: FakeError};
}) {
  const calls: string[] = [];
  const client = {
    auth: {
      signInWithPassword: async (c: {email: string}) => (
        calls.push(`signIn:${c.email}`),
        replies.signIn
      ),
      signUp: async (c: {email: string}) => (
        calls.push(`signUp:${c.email}`),
        replies.signUp ?? fail(null)
      ),
      updateUser: async (c: {data: {name: string}}) => (
        calls.push(`update:${c.data.name}`),
        replies.updateUser ?? fail(null)
      ),
      signOut: async (o?: {scope?: string}) => (
        calls.push(`signOut:${o?.scope ?? 'default'}`),
        replies.signOut ?? {error: null}
      ),
    },
    rpc: async (name: string) => (calls.push(`rpc:${name}`), replies.rpc ?? {error: null}),
  } as unknown as AuthClient;
  return {calls, auth: createAuthService(client)};
}

test('existing account + right password signs in without creating anything', async () => {
  const {calls, auth} = fakeClient({signIn: ok(USER)});
  const result = await auth.signInOrSignUp('  Asha@Example.com ', 'secret1');
  assert.equal(result.isNewAccount, false);
  assert.equal(result.user.email, 'asha@example.com');
  assert.deepEqual(calls, ['signIn:asha@example.com']);
});

test('invalid credentials falls through to sign-up and logs the new user in', async () => {
  const {calls, auth} = fakeClient({signIn: fail(INVALID), signUp: ok(USER)});
  const result = await auth.signInOrSignUp('asha@example.com', 'secret1');
  assert.equal(result.isNewAccount, true);
  assert.deepEqual(calls, ['signIn:asha@example.com', 'signUp:asha@example.com']);
});

test('"User already registered" means wrong password for an existing account', async () => {
  const {auth} = fakeClient({
    signIn: fail(INVALID),
    signUp: fail({code: 'user_already_exists', message: 'User already registered', status: 422}),
  });
  await assert.rejects(auth.signInOrSignUp('asha@example.com', 'secret1'), {
    code: 'wrong-password',
    message: 'Incorrect password for this account. Please try again.',
  });
});

test('a sign-up that returns a user with empty identities is also wrong-password', async () => {
  const {auth} = fakeClient({signIn: fail(INVALID), signUp: ok({...USER, identities: []}, false)});
  await assert.rejects(auth.signInOrSignUp('asha@example.com', 'secret1'), {
    code: 'wrong-password',
  });
});

test('other sign-in failures (network, rate limit) never create an account', async () => {
  const {calls, auth} = fakeClient({
    signIn: fail({code: 'over_request_rate_limit', status: 429, message: 'x'}),
  });
  await assert.rejects(auth.signInOrSignUp('asha@example.com', 'secret1'), {code: 'unavailable'});
  assert.deepEqual(calls, ['signIn:asha@example.com']);
});

test('sign-up without a session (email confirmation on) is reported, not treated as signed in', async () => {
  const {auth} = fakeClient({signIn: fail(INVALID), signUp: ok(USER, false)});
  await assert.rejects(auth.signInOrSignUp('asha@example.com', 'secret1'), {code: 'unavailable'});
});

test('validates email and 6-character password before calling Supabase', async () => {
  const {calls, auth} = fakeClient({signIn: ok(USER)});
  await assert.rejects(auth.signInOrSignUp('not-an-email', 'secret1'), {code: 'invalid-email'});
  await assert.rejects(auth.signInOrSignUp('a@b.co', '12345'), {code: 'weak-password'});
  assert.equal(calls.length, 0);
  await auth.signInOrSignUp('a@b.co', '123456');
  assert.equal(calls.length, 1);
});

test('update name stores it in user metadata', async () => {
  const {calls, auth} = fakeClient({
    signIn: ok(USER),
    updateUser: {data: {user: {...USER, user_metadata: {name: 'Asha Verma'}}}, error: null},
  });
  await assert.rejects(auth.updateName('   '), {code: 'invalid-name'});
  const updated = await auth.updateName('  Asha   Verma ');
  assert.equal(updated.name, 'Asha Verma');
  assert.deepEqual(calls, ['update:Asha Verma']);
});

test("delete account calls the backend function, then clears this device's session", async () => {
  const {calls, auth} = fakeClient({signIn: ok(USER)});
  await auth.deleteAccount();
  assert.deepEqual(calls, ['rpc:delete_my_account', 'signOut:local']);
});

test('delete account failures keep the session and say why', async () => {
  const missing = fakeClient({
    signIn: ok(USER),
    rpc: {error: {code: 'PGRST202', message: 'not found'}},
  });
  await assert.rejects(missing.auth.deleteAccount(), {
    code: 'unavailable',
    message: /isn't set up/,
  });
  const failed = fakeClient({signIn: ok(USER), rpc: {error: {code: '500', message: 'boom'}}});
  await assert.rejects(failed.auth.deleteAccount(), {code: 'unavailable'});
  const loggedOut = fakeClient({
    signIn: ok(USER),
    rpc: {error: {code: '28000', message: 'Not signed in'}},
  });
  await assert.rejects(loggedOut.auth.deleteAccount(), {code: 'not-signed-in'});
  for (const c of [missing, failed, loggedOut])
    assert.deepEqual(c.calls, ['rpc:delete_my_account']);
});

test('validation helpers', () => {
  assert.equal(isValidEmail('asha@example.com'), true);
  assert.equal(isValidEmail('asha@example'), false);
  assert.equal(isValidEmail('as ha@example.com'), false);
  assert.equal(validatePassword(''), 'Enter a password.');
  assert.equal(validatePassword('12345'), 'Use at least 6 characters.');
  assert.equal(validatePassword('123456'), null);
  assert.equal(normalizeName('x'.repeat(61)), null);
  assert.equal(initialsFor('Asha Verma', 'a@b.co'), 'AV');
  assert.equal(initialsFor('', 'asha.verma@b.co'), 'AV');
});

// --- Sign in only (Rizz's in-chat sign-in) ----------------------------------
/** Records the exact credentials sent to Supabase Auth. */
function signInClient(reply: Reply) {
  const sent: Record<string, string>[] = [];
  const calls: string[] = [];
  const client = {
    auth: {
      signInWithPassword: async (credentials: Record<string, string>) => (
        sent.push(credentials),
        calls.push('signInWithPassword'),
        reply
      ),
      signUp: async () => (calls.push('signUp'), fail(null)),
      updateUser: async () => fail(null),
      signOut: async () => ({error: null}),
    },
    rpc: async () => ({error: null}),
  } as unknown as AuthClient;
  return {sent, calls, auth: createAuthService(client)};
}

test('signIn: an existing account signs in with signInWithPassword (email normalised)', async () => {
  const {sent, calls, auth} = signInClient(ok(USER));
  const result = await auth.signIn('  Asha@Example.com ', 'secret1');
  assert.equal(result.user.id, 'u1');
  assert.equal(result.isNewAccount, false);
  assert.deepEqual(sent, [{email: 'asha@example.com', password: 'secret1'}]);
  assert.deepEqual(calls, ['signInWithPassword']);
});

test('signIn: an incorrect password is reported and never creates an account', async () => {
  const {calls, auth} = signInClient(fail(INVALID));
  await assert.rejects(auth.signIn('asha@example.com', 'wrong-one'), (error) => {
    assert.ok(error instanceof AuthError);
    assert.equal(error.code, 'wrong-password');
    // Same message for an unknown email, so accounts can't be probed.
    assert.equal(error.message, 'Incorrect email or password. Please try again.');
    // The password is never part of an error message.
    assert.ok(!error.message.includes('wrong-one'));
    return true;
  });
  assert.deepEqual(calls, ['signInWithPassword']);
});

test('signIn: phone numbers are rejected as identifiers, before Supabase is called', async () => {
  const {sent, calls, auth} = signInClient(ok(USER));
  for (const phone of ['98765 43210', '+91 98765-43210', '9876543210']) {
    await assert.rejects(auth.signIn(phone, 'secret1'), {
      code: 'invalid-email',
      message: "Phone numbers can't be used to sign in. Use the email address on your account.",
    });
  }
  assert.deepEqual(sent, []);
  assert.deepEqual(calls, []);
});

test('signInOrSignUp (Profile): phone numbers are refused, email + password still works', async () => {
  const phone = signInClient(ok(USER));
  await assert.rejects(phone.auth.signInOrSignUp('9876543210', 'secret1'), {code: 'invalid-email'});
  assert.deepEqual(phone.calls, []);

  const email = signInClient(ok(USER));
  const result = await email.auth.signInOrSignUp('Asha@Example.com', 'secret1');
  assert.equal(result.user.email, 'asha@example.com');
  assert.deepEqual(email.sent, [{email: 'asha@example.com', password: 'secret1'}]);
});

test('signIn: only email + password ever reach Supabase (never a phone field)', async () => {
  const {sent, auth} = signInClient(ok(USER));
  await auth.signIn('asha@example.com', 'secret1');
  assert.deepEqual(sent, [{email: 'asha@example.com', password: 'secret1'}]);
});

test('signIn: missing password or a malformed email is caught before calling Supabase', async () => {
  const {calls, auth} = signInClient(ok(USER));
  await assert.rejects(auth.signIn('asha@example.com', ''), {code: 'wrong-password'});
  await assert.rejects(auth.signIn('asha', 'secret1'), {code: 'invalid-email'});
  assert.deepEqual(calls, []);
});

test('signIn: rate limits and outages are not reported as a wrong password', async () => {
  const limited = signInClient(fail({code: 'over_request_rate_limit', status: 429}));
  await assert.rejects(limited.auth.signIn('asha@example.com', 'secret1'), {
    code: 'unavailable',
    message: 'Too many attempts. Please wait a moment and try again.',
  });
});
