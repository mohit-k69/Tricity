import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  ACCOUNT_EMAIL_KEY,
  forgetAccountEmail,
  recallAccountEmail,
  rememberAccountEmail,
  type EmailStorage,
} from '../src/utils/accountEmail.ts';

function memoryStorage(): EmailStorage & {items: Map<string, string>} {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

test('the last signed-in email is remembered (normalised) and recalled', () => {
  const storage = memoryStorage();
  assert.equal(recallAccountEmail(storage), null);
  rememberAccountEmail(storage, ' Asha@Example.com ');
  assert.equal(recallAccountEmail(storage), 'asha@example.com');
  // Only this one key, holding only the email.
  assert.deepEqual([...storage.items], [[ACCOUNT_EMAIL_KEY, 'asha@example.com']]);
});

test('nothing but a valid email is stored or recalled: never a phone number or a guess', () => {
  const storage = memoryStorage();
  rememberAccountEmail(storage, '9876543210');
  rememberAccountEmail(storage, '');
  assert.equal(storage.items.size, 0);
  storage.items.set(ACCOUNT_EMAIL_KEY, 'not an email');
  assert.equal(recallAccountEmail(storage), null);
});

test('forgotten after the account is deleted; blocked storage is harmless', () => {
  const storage = memoryStorage();
  rememberAccountEmail(storage, 'asha@example.com');
  forgetAccountEmail(storage);
  assert.equal(recallAccountEmail(storage), null);

  const blocked: EmailStorage = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
  assert.doesNotThrow(() => rememberAccountEmail(blocked, 'asha@example.com'));
  assert.equal(recallAccountEmail(blocked), null);
  assert.doesNotThrow(() => forgetAccountEmail(blocked));
  assert.equal(recallAccountEmail(null), null);
});
