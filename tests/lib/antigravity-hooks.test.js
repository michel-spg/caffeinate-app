import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AG_KEY, expectedAntigravityEntry, addAntigravityHooks, removeAntigravityHooks, antigravityHooksState,
} from '../../src/lib/antigravity-hooks.js';

test('add setzt eigenen Schlüssel, andere bleiben', () => {
  const user = { 'my-linter': { PostToolUse: [] } };
  const h = addAntigravityHooks(user);
  assert.deepEqual(h[AG_KEY], expectedAntigravityEntry());
  assert.deepEqual(h['my-linter'], user['my-linter']);
  assert.equal(antigravityHooksState(h), 'active');
  assert.deepEqual(Object.keys(user), ['my-linter']);
});
test('remove löscht nur den eigenen Schlüssel', () => {
  const user = { 'my-linter': {} };
  assert.deepEqual(removeAntigravityHooks(addAntigravityHooks(user)), user);
});
test('state partial bei veraltetem Eintrag', () => {
  assert.equal(antigravityHooksState({ [AG_KEY]: { enabled: true } }), 'partial');
});
test('state active unabhängig von der Schlüsselreihenfolge', () => {
  const reordered = Object.fromEntries(Object.entries(expectedAntigravityEntry()).reverse());
  assert.equal(antigravityHooksState({ [AG_KEY]: reordered }), 'active');
});
test('state absent ohne Schlüssel', () => assert.equal(antigravityHooksState({}), 'absent'));
