import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hookCommand, isOurCommand } from '../../src/lib/hook-command.js';

test('hookCommand ist abgesichert', () => {
  assert.equal(hookCommand('start', 'claude'),
    '[ -x "$HOME/.agent-awake/bin/agent-awake" ] && "$HOME/.agent-awake/bin/agent-awake" start claude || true');
});

test('abgesicherter Befehl ohne installiertes Skript: Exit 0, keine Ausgabe', () => {
  const home = mkdtempSync(join(tmpdir(), 'aa-'));
  const out = execFileSync('bash', ['-c', hookCommand('start', 'claude')], { env: { HOME: home, PATH: process.env.PATH } });
  assert.equal(out.toString(), '');
});

test('isOurCommand erkennt nur eigene Befehle', () => {
  assert.equal(isOurCommand(hookCommand('stop', 'claude')), true);
  assert.equal(isOurCommand('say fertig'), false);
  assert.equal(isOurCommand(undefined), false);
});
