import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createAuthService, type AuthClient} from '../src/services/authService.ts';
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
