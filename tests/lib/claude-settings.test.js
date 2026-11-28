import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addClaudeHooks, removeClaudeHooks, claudeHooksState, CLAUDE_EVENTS } from '../../src/lib/claude-settings.js';
import { hookCommand } from '../../src/lib/hook-command.js';

test('add auf leere Settings erzeugt alle 6 Events', () => {
  const s = addClaudeHooks({});
  assert.deepEqual(Object.keys(s.hooks).sort(), Object.keys(CLAUDE_EVENTS).sort());
  assert.equal(s.hooks.PostToolUse[0].matcher, '*');
  assert.equal(claudeHooksState(s), 'active');
});

test('fremde Hooks und Einstellungen bleiben erhalten', () => {
  const user = { model: 'opus', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say fertig' }] }] } };
  const s = addClaudeHooks(user);
  assert.equal(s.model, 'opus');
  assert.ok(s.hooks.Stop.some((g) => g.hooks.some((h) => h.command === 'say fertig')));
  assert.deepEqual(removeClaudeHooks(s), user);
  assert.deepEqual(user.hooks.Stop.length, 1);
});

test('eigener Handler in gemeinsamer Gruppe: nur er verschwindet', () => {
  const s = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'x' }, { type: 'command', command: hookCommand('stop', 'claude') }] }] } };
  assert.deepEqual(removeClaudeHooks(s), { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'x' }] }] } });
});

test('zweimal add dupliziert nicht', () => {
  const once = addClaudeHooks({});
  assert.deepEqual(addClaudeHooks(once), once);
});

test('remove auf Settings ohne eigene Hooks ändert nichts', () => {
  const s = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'x' }] }], PreToolUse: [] } };
  assert.deepEqual(removeClaudeHooks(s), s);
});

test('unerwartete Struktur von hooks wird nicht überschrieben', () => {
  assert.throws(() => addClaudeHooks({ hooks: { Stop: { kaputt: true } } }), /Unerwartete Struktur/);
  assert.throws(() => addClaudeHooks({ hooks: 'x' }), /Unerwartete Struktur/);
});

test('state partial, wenn ein Event fehlt', () => {
  const s = addClaudeHooks({});
  delete s.hooks.SessionEnd;
  assert.equal(claudeHooksState(s), 'partial');
});

test('state partial bei verändertem Befehl', () => {
  const s = addClaudeHooks({});
  s.hooks.Stop[0].hooks[0].command = '"$HOME/.agent-awake/bin/agent-awake" stop claude';
  assert.equal(claudeHooksState(s), 'partial');
});

test('state absent bei leeren Settings', () => assert.equal(claudeHooksState({}), 'absent'));
