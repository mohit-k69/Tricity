import assert from 'node:assert/strict';
import {test} from 'node:test';
import {shouldClearChat} from '../src/utils/chatSession.ts';

test('signing out or deleting the account clears the chat', () => {
  assert.equal(shouldClearChat('user-a', null), true);
});

test('another account signing in clears the chat', () => {
  assert.equal(shouldClearChat('user-a', 'user-b'), true);
});

test('a guest signing in mid-chat keeps the conversation', () => {
  assert.equal(shouldClearChat(null, 'user-a'), false);
});

test('nothing changes while the same user (or guest) stays', () => {
  assert.equal(shouldClearChat('user-a', 'user-a'), false);
  assert.equal(shouldClearChat(null, null), false);
});
