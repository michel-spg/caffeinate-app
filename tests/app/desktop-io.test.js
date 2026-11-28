import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeDesktop } from './fake-desktop.js';
import { CLAUDE_SETTINGS, SCRIPT, CONFIG_FILE, VERSION_FILE } from '../../src/app/paths.js';
import {
  readJsonFile, writeJsonFile, installCore, coreVersion, readConfig, writeConfig, runStatus,
} from '../../src/app/desktop-io.js';
import { DEFAULT_CONFIG } from '../../src/lib/config.js';

const STATUS = '"$HOME/.agent-awake/bin/agent-awake" status';
const CHMOD = 'chmod 755 "$HOME/.agent-awake/bin/agent-awake"';

test('fehlende Datei → value null', async () => {
  assert.deepEqual(await readJsonFile(createFakeDesktop(), CLAUDE_SETTINGS), { ok: true, value: null });
});
test('leere Datei → {}', async () => {
  const d = createFakeDesktop({ files: { [CLAUDE_SETTINGS]: '  \n' } });
  assert.deepEqual(await readJsonFile(d, CLAUDE_SETTINGS), { ok: true, value: {} });
});
test('ungültiges JSON → Fehler, Datei unverändert', async () => {
  const d = createFakeDesktop({ files: { [CLAUDE_SETTINGS]: '{ // kommentar' } });
  const r = await readJsonFile(d, CLAUDE_SETTINGS);
  assert.equal(r.ok, false);
  assert.match(r.error, /kein gültiges JSON/);
  assert.equal(d.files.get(CLAUDE_SETTINGS), '{ // kommentar');
});
test('gültiges JSON, das kein Objekt ist, gilt als ungültig', async () => {
  for (const text of ['[]', '5', 'null', '"x"']) {
    const d = createFakeDesktop({ files: { [CLAUDE_SETTINGS]: text } });
    assert.equal((await readJsonFile(d, CLAUDE_SETTINGS)).ok, false, text);
  }
});
test('anderer Lesefehler → Fehler statt "fehlt"', async () => {
  const d = createFakeDesktop();
  d.fs.readFile = async () => { throw new Error('EACCES: verboten'); };
  const r = await readJsonFile(d, CLAUDE_SETTINGS);
  assert.equal(r.ok, false);
  assert.match(r.error, /EACCES/);
});
test('writeJsonFile sichert einmal, nie zweimal', async () => {
  const d = createFakeDesktop({ files: { [CLAUDE_SETTINGS]: '{"a":1}' } });
  await writeJsonFile(d, CLAUDE_SETTINGS, { a: 2 });
  await writeJsonFile(d, CLAUDE_SETTINGS, { a: 3 });
  assert.equal(d.files.get(CLAUDE_SETTINGS + '.agent-awake.bak'), '{"a":1}');
  assert.equal(d.files.get(CLAUDE_SETTINGS), '{\n  "a": 3\n}\n');
});
test('writeJsonFile legt fehlende Datei samt Ordner an, ohne Sicherung', async () => {
  const d = createFakeDesktop();
  await writeJsonFile(d, CLAUDE_SETTINGS, {});
  assert.equal(d.files.size, 1);
});
test('installCore schreibt Skript, chmod, Version, Default-Config', async () => {
  const d = createFakeDesktop();
  await installCore(d, { script: '#!/bin/bash', version: '0.1.0' });
  assert.equal(d.files.get(SCRIPT), '#!/bin/bash');
  assert.equal(d.files.has(SCRIPT + '.new'), false);
  assert.ok(d.calls.exec.includes(CHMOD));
  assert.equal(await coreVersion(d), '0.1.0');
  assert.deepEqual(await readConfig(d), DEFAULT_CONFIG);
});
test('installCore: scheitert chmod, wird keine Version vermerkt', async () => {
  const d = createFakeDesktop({ execResults: { [CHMOD]: { stdout: '', stderr: 'nein', code: 1 } } });
  await assert.rejects(installCore(d, { script: 'x', version: '0.1.0' }), /nein/);
  assert.equal(d.files.has(VERSION_FILE), false);
});
test('installCore überschreibt bestehende Config nicht', async () => {
  const d = createFakeDesktop({ files: { [CONFIG_FILE]: '{"paused": true}' } });
  await installCore(d, { script: 'x', version: '0.1.0' });
  assert.equal(d.files.get(CONFIG_FILE), '{"paused": true}');
});
test('coreVersion ohne Installation → null', async () => {
  assert.equal(await coreVersion(createFakeDesktop()), null);
});
test('writeConfig normalisiert, ohne Sicherung; kaputte Config → Standard', async () => {
  const d = createFakeDesktop({ files: { [CONFIG_FILE]: 'kaputt' } });
  assert.deepEqual(await readConfig(d), DEFAULT_CONFIG);
  await writeConfig(d, { paused: true });
  assert.equal((await readConfig(d)).paused, true);
  assert.equal(d.files.size, 1);
});
test('runStatus parst Skript-Ausgabe', async () => {
  const d = createFakeDesktop({ execResults: { [STATUS]: { stdout: '[{"agent":"claude","sessionId":"s"}]', code: 0 } } });
  assert.equal((await runStatus(d)).length, 1);
});
test('runStatus wirft bei Fehlercode', async () => {
  const d = createFakeDesktop({ execResults: { [STATUS]: { stdout: '', stderr: 'not found', code: 127 } } });
  await assert.rejects(runStatus(d), /not found/);
});
