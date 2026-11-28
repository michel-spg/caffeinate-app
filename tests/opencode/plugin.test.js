// Schnittstelle von OpenCode 2.x. Event-Namen und -Form stammen aus /openapi.json von OpenCode 2.4.2.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, realpathSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const pluginPath = '../../integrations/opencode/agent-awake.js';
const plugin = async () => (await import(pluginPath)).default;

// Ersatzskript, das jeden Aufruf mitschreibt.
function home({ withScript = true } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'aa-oc-')));
  if (withScript) {
    mkdirSync(join(dir, '.agent-awake/bin'), { recursive: true });
    const script = join(dir, '.agent-awake/bin/agent-awake');
    writeFileSync(script, '#!/bin/bash\necho "$1 $2 $AGENT_AWAKE_SESSION $AGENT_AWAKE_PID $(pwd)" >> "$HOME/calls.log"\n');
    chmodSync(script, 0o755);
  }
  process.env.HOME = dir;
  return dir;
}

const calls = (dir) =>
  existsSync(join(dir, 'calls.log')) ? readFileSync(join(dir, 'calls.log'), 'utf8').trim().split('\n') : [];
const event = (type, sessionID = 'ses_1', extra = {}) => ({ id: 'evt', type, data: { sessionID }, ...extra });

// Spielt die Events ab und wartet, bis das Plugin alle verarbeitet hat.
async function play(events) {
  let finished;
  const done = new Promise((resolve) => { finished = resolve; });
  const ctx = {
    event: {
      async *subscribe() {
        try { yield* events; } finally { finished(); }
      },
    },
  };
  const cleanup = await (await plugin()).setup(ctx);
  await done;
  return cleanup;
}

const actions = (dir) => calls(dir).map((line) => line.split(' ')[0]);

test('Standard-Export mit id und setup, wie OpenCode 2 ihn verlangt', async () => {
  const module = await import(pluginPath);
  assert.deepEqual(Object.keys(module), ['default']);
  assert.equal(module.default.id, 'agent-awake');
  assert.equal(typeof module.default.setup, 'function');
});

test('Lauf beginnt → start, Aktivität → beat, Ende → stop, in dieser Reihenfolge', async () => {
  const dir = home();
  await play([
    event('session.execution.started'),
    event('session.step.started'),
    event('session.tool.called'),
    event('session.tool.success'),
    event('session.tool.failed'),
    event('session.execution.succeeded'),
  ]);
  assert.deepEqual(actions(dir), ['start', 'beat', 'beat', 'beat', 'beat', 'stop']);
  assert.ok(calls(dir)[0].startsWith(`start opencode ses_1 ${process.pid} `));
});

test('Fehler, Abbruch und Löschen stoppen', async () => {
  const dir = home();
  await play([
    event('session.execution.failed'),
    { ...event('session.execution.interrupted'), data: { sessionID: 'ses_1', reason: 'user' } },
    event('session.deleted'),
  ]);
  assert.deepEqual(actions(dir), ['stop', 'stop', 'stop']);
});

test('von einem neuen Lauf abgelöst: kein stop', async () => {
  const dir = home();
  await play([{ ...event('session.execution.interrupted'), data: { sessionID: 'ses_1', reason: 'superseded' } }]);
  assert.deepEqual(actions(dir), []);
});

test('Projektordner kommt aus event.location', async () => {
  const dir = home();
  const project = join(dir, 'mein projekt');
  mkdirSync(project);
  await play([event('session.execution.started', 'ses_1', { location: { directory: project } })]);
  assert.ok(calls(dir)[0].endsWith(` ${project}`), calls(dir)[0]);
});

test('nicht vorhandener Projektordner verhindert den Aufruf nicht', async () => {
  const dir = home();
  await play([event('session.execution.started', 'ses_1', { location: { directory: '/gibt/es/nicht' } })]);
  assert.deepEqual(actions(dir), ['start']);
});

test('fremde Events und Events ohne sessionID: keine Aufrufe', async () => {
  const dir = home();
  await play([event('session.text.delta'), { type: 'session.execution.started', data: {} }, { type: 'x' }]);
  assert.deepEqual(actions(dir), []);
});

test('ohne Skript: keine Aufrufe, kein Fehler', async () => {
  const dir = home({ withScript: false });
  await play([event('session.execution.started')]);
  assert.deepEqual(actions(dir), []);
});

test('setup kehrt sofort zurück; cleanup beendet das Abonnement', async () => {
  home();
  let signal;
  const ctx = {
    event: {
      async *subscribe(options) {
        signal = options.signal;
        await new Promise((resolve) => signal.addEventListener('abort', resolve));
      },
    },
  };
  const cleanup = await (await plugin()).setup(ctx);
  assert.equal(signal.aborted, false);
  await cleanup();
  assert.equal(signal.aborted, true);
});
