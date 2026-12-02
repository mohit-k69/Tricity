import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createLocalAuthService} from '../src/services/authService.ts';
import {initialsFor, isValidEmail, normalizeName, validatePassword} from '../src/utils/authValidation.ts';

const service = () => createLocalAuthService({storage: null, delayMs: 0});

test('first email+password creates the account and signs in', async () => {
  const auth = service();
  const result = await auth.continueWithEmail('  Asha@Example.com ', 'secret123');
  assert.equal(result.isNewAccount, true);
  assert.equal(result.user.email, 'asha@example.com');
  assert.deepEqual(await auth.getCurrentUser(), result.user);
});

test('same email + right password signs in; wrong password is rejected', async () => {
  const auth = service();
  await auth.continueWithEmail('asha@example.com', 'secret123');
  await auth.signOut();
  assert.equal(await auth.getCurrentUser(), null);

  const again = await auth.continueWithEmail('ASHA@example.com', 'secret123');
  assert.equal(again.isNewAccount, false);

  await auth.signOut();
  await assert.rejects(auth.continueWithEmail('asha@example.com', 'wrongpass1'), {code: 'wrong-password'});
  assert.equal(await auth.getCurrentUser(), null);
});

test('validation errors', async () => {
  const auth = service();
  await assert.rejects(auth.continueWithEmail('not-an-email', 'secret123'), {code: 'invalid-email'});
  await assert.rejects(auth.continueWithEmail('a@b.co', 'short'), {code: 'weak-password'});
});

test('google account: create, reuse, and email/password is redirected to Google', async () => {
  const auth = service();
  const first = await auth.continueWithGoogle();
  assert.equal(first.isNewAccount, true);
  assert.equal(first.user.provider, 'google');
  await auth.signOut();
  assert.equal((await auth.continueWithGoogle()).isNewAccount, false);
  await auth.signOut();
  await assert.rejects(auth.continueWithEmail(first.user.email, 'secret123'), {code: 'use-google'});
});

test('update name requires a session and a real name', async () => {
  const auth = service();
  await assert.rejects(auth.updateName('Asha'), {code: 'not-signed-in'});
  await auth.continueWithEmail('asha@example.com', 'secret123');
  await assert.rejects(auth.updateName('   '), {code: 'invalid-name'});
  assert.equal((await auth.updateName('  Asha   Verma ')).name, 'Asha Verma');
  assert.equal((await auth.getCurrentUser())?.name, 'Asha Verma');
});

test('validation helpers', () => {
  assert.equal(isValidEmail('asha@example.com'), true);
  assert.equal(isValidEmail('asha@example'), false);
  assert.equal(isValidEmail('as ha@example.com'), false);
  assert.equal(validatePassword(''), 'Enter a password.');
  assert.equal(validatePassword('12345678'), null);
  assert.equal(normalizeName('x'.repeat(61)), null);
  assert.equal(initialsFor('Asha Verma', 'a@b.co'), 'AV');
  assert.equal(initialsFor('', 'asha.verma@b.co'), 'AV');
});
