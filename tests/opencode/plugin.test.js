import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const pluginPath = '../../integrations/opencode/agent-awake.js';
let calls = [];

function fake$(strings, ...values) {
  const call = { cmd: strings.reduce((out, s, i) => out + s + (values[i] ?? ''), ''), env: null };
  calls.push(call);
  const chain = Promise.resolve();
  chain.env = (env) => { call.env = env; return chain; };
  chain.quiet = () => chain;
  chain.nothrow = () => chain;
  return chain;
}

function home({ withScript }) {
  const dir = mkdtempSync(join(tmpdir(), 'aa-oc-'));
  if (withScript) {
    mkdirSync(join(dir, '.agent-awake/bin'), { recursive: true });
    writeFileSync(join(dir, '.agent-awake/bin/agent-awake'), '');
  }
  process.env.HOME = dir;
}

const load = async () => (await import(pluginPath)).AgentAwake({ $: fake$ });
const status = (type) => ({ event: { type: 'session.status', properties: { sessionID: 'ses_1', status: { type } } } });
const summary = () => calls.map((c) => c.cmd.split(' ').slice(-2).join(' '));

beforeEach(() => { calls = []; });

test('busy startet, idle stoppt, Tool beatet', async () => {
  home({ withScript: true });
  const hooks = await load();
  await hooks.event(status('busy'));
  await hooks['tool.execute.after']({ sessionID: 'ses_1' }, {});
  await hooks.event({ event: { type: 'session.idle', properties: { sessionID: 'ses_1' } } });
  assert.deepEqual(summary(), ['start opencode', 'beat opencode', 'stop opencode']);
  assert.equal(calls[0].env.AGENT_AWAKE_SESSION, 'ses_1');
  assert.equal(calls[0].env.AGENT_AWAKE_PID, String(process.pid));
});

test('status idle, deleted und error stoppen; retry und Fremdes nicht', async () => {
  home({ withScript: true });
  const hooks = await load();
  await hooks.event(status('idle'));
  await hooks.event({ event: { type: 'session.deleted', properties: { sessionID: 'ses_1' } } });
  await hooks.event({ event: { type: 'session.error', properties: { sessionID: 'ses_1' } } });
  await hooks.event(status('retry'));
  await hooks.event({ event: { type: 'message.updated', properties: { sessionID: 'ses_1' } } });
  assert.deepEqual(summary(), ['stop opencode', 'stop opencode', 'stop opencode']);
});

test('session.deleted mit ID nur unter info.id', async () => {
  home({ withScript: true });
  const hooks = await load();
  await hooks.event({ event: { type: 'session.deleted', properties: { info: { id: 'ses_2' } } } });
  assert.equal(calls[0].env.AGENT_AWAKE_SESSION, 'ses_2');
});

test('ohne ID: keine Aufrufe', async () => {
  home({ withScript: true });
  const hooks = await load();
  await hooks.event({ event: { type: 'session.error', properties: {} } });
  assert.equal(calls.length, 0);
});

test('ohne Skript: keine Aufrufe', async () => {
  home({ withScript: false });
  const hooks = await load();
  await hooks.event(status('busy'));
  assert.equal(calls.length, 0);
});

test('genau ein Export', async () => {
  assert.deepEqual(Object.keys(await import(pluginPath)), ['AgentAwake']);
});
