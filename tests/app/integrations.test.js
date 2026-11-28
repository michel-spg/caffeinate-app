import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeDesktop } from './fake-desktop.js';
import { AA_HOME, SCRIPT, CLAUDE_DIR, CLAUDE_SETTINGS, AG_HOOKS, OPENCODE_PLUGIN } from '../../src/app/paths.js';
import { AGENTS, detectAgent, enableAgent, disableAgent, removeEverything } from '../../src/app/integrations.js';

const V = { version: '0.1.0' };
const PLUGIN = '// agent-awake-version: 0.1.0\n';
const XDG = `/bin/zsh -lc 'printf %s "$XDG_CONFIG_HOME"'`;
const USER = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say fertig' }] }] } };
const state = async (d, agent) => (await detectAgent(d, agent, V)).state;

test('AGENTS', () => assert.deepEqual(AGENTS, ['claude', 'antigravity', 'opencode']));
test('Claude: missing ohne ~/.claude', async () => {
  assert.equal(await state(createFakeDesktop(), 'claude'), 'missing');
});
test('Claude: enable → active, disable → available, Nutzer-Hooks bleiben', async () => {
  const d = createFakeDesktop({ files: { [CLAUDE_SETTINGS]: JSON.stringify(USER) }, dirs: [CLAUDE_DIR] });
  assert.equal(await state(d, 'claude'), 'available');
  await enableAgent(d, 'claude', {});
  assert.equal(await state(d, 'claude'), 'active');
  await disableAgent(d, 'claude');
  assert.equal(await state(d, 'claude'), 'available');
  assert.deepEqual(JSON.parse(d.files.get(CLAUDE_SETTINGS)), USER);
});
test('Claude: fehlende settings.json wird angelegt, leere gilt als {}', async () => {
  for (const files of [{}, { [CLAUDE_SETTINGS]: '' }]) {
    const d = createFakeDesktop({ files, dirs: [CLAUDE_DIR] });
    await enableAgent(d, 'claude', {});
    assert.equal(await state(d, 'claude'), 'active');
  }
});
test('Claude: ungültige settings.json → error, enable/disable werfen, Datei unverändert', async () => {
  const d = createFakeDesktop({ files: { [CLAUDE_SETTINGS]: '{ kaputt' }, dirs: [CLAUDE_DIR] });
  const result = await detectAgent(d, 'claude', V);
  assert.equal(result.state, 'error');
  assert.match(result.message, /kein gültiges JSON/);
  await assert.rejects(enableAgent(d, 'claude', {}), /kein gültiges JSON/);
  await assert.rejects(disableAgent(d, 'claude'), /kein gültiges JSON/);
  assert.deepEqual([...d.files], [[CLAUDE_SETTINGS, '{ kaputt']]);
});
test('disable ohne eigene Einträge schreibt nichts', async () => {
  const text = JSON.stringify(USER);
  const d = createFakeDesktop({ files: { [CLAUDE_SETTINGS]: text }, dirs: [CLAUDE_DIR] });
  await disableAgent(d, 'claude');
  await disableAgent(d, 'antigravity');
  assert.deepEqual([...d.files], [[CLAUDE_SETTINGS, text]]);
});
test('Antigravity: enable legt ~/.gemini/config/hooks.json an', async () => {
  const d = createFakeDesktop({ dirs: ['~/.gemini/antigravity'] });
  await enableAgent(d, 'antigravity', {});
  assert.ok(JSON.parse(d.files.get(AG_HOOKS))['agent-awake']);
  assert.equal(await state(d, 'antigravity'), 'active');
});
test('OpenCode: enable → active, disable verschiebt Plugin in den Papierkorb', async () => {
  const d = createFakeDesktop({ dirs: ['~/.config/opencode'] });
  assert.equal(await state(d, 'opencode'), 'available');
  await enableAgent(d, 'opencode', { opencodePlugin: PLUGIN });
  assert.equal(await state(d, 'opencode'), 'active');
  await disableAgent(d, 'opencode');
  assert.deepEqual(d.calls.trash, [OPENCODE_PLUGIN]);
});
test('OpenCode: Plugin mit anderer Version → partial', async () => {
  for (const old of ['0.0.9', '0.1.00']) {
    const d = createFakeDesktop({ dirs: ['~/.opencode'], files: { [OPENCODE_PLUGIN]: `// agent-awake-version: ${old}\n` } });
    assert.equal(await state(d, 'opencode'), 'partial', old);
  }
});
test('OpenCode: XDG_CONFIG_HOME wird beachtet', async () => {
  const d = createFakeDesktop({
    dirs: ['/Users/x/cfg/opencode'],
    execResults: { [XDG]: { stdout: 'Profil-Ausgabe\n/Users/x/cfg', code: 0 } },
  });
  await enableAgent(d, 'opencode', { opencodePlugin: PLUGIN });
  assert.ok(d.files.has('/Users/x/cfg/opencode/plugins/agent-awake.js'));
  assert.equal(await state(d, 'opencode'), 'active');
});
test('removeEverything: Hooks raus, stop-all, Ordner in den Papierkorb', async () => {
  const d = createFakeDesktop({
    files: { [CLAUDE_SETTINGS]: JSON.stringify(USER), [SCRIPT]: 'x' },
    dirs: [CLAUDE_DIR, '~/.opencode'],
  });
  await enableAgent(d, 'claude', {});
  await enableAgent(d, 'opencode', { opencodePlugin: PLUGIN });
  await removeEverything(d);
  assert.deepEqual(JSON.parse(d.files.get(CLAUDE_SETTINGS)), USER);
  assert.ok(d.calls.exec.includes('"$HOME/.agent-awake/bin/agent-awake" stop-all'));
  assert.deepEqual(d.calls.trash, [OPENCODE_PLUGIN, AA_HOME]);
});
test('removeEverything: kaputte Konfig stoppt den Rest nicht, wird aber gemeldet', async () => {
  const d = createFakeDesktop({
    files: { [CLAUDE_SETTINGS]: '{ kaputt', [SCRIPT]: 'x' },
    dirs: [CLAUDE_DIR, '~/.opencode'],
  });
  await enableAgent(d, 'opencode', { opencodePlugin: PLUGIN });
  await assert.rejects(removeEverything(d), /kein gültiges JSON/);
  assert.deepEqual(d.calls.trash, [OPENCODE_PLUGIN, AA_HOME]);
  assert.equal(d.files.get(CLAUDE_SETTINGS), '{ kaputt');
});
