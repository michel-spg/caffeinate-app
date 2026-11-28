import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStatus, formatDuration, sessionLine, summarize, trayMenu } from '../../src/lib/status.js';

const actions = { togglePause() {}, openWindow() {} };

test('parseStatus verträgt Müll', () => {
  assert.deepEqual(parseStatus('kaputt'), []);
  assert.deepEqual(parseStatus('{}'), []);
  assert.deepEqual(parseStatus('[null,1,{"agent":"claude"},{"sessionId":"x"}]'), []);
  assert.equal(parseStatus('[{"agent":"claude","sessionId":"s"}]\n').length, 1);
});
test('formatDuration', () => {
  assert.equal(formatDuration(30), '<1 min');
  assert.equal(formatDuration(720), '12 min');
  assert.equal(formatDuration(3900), '1 h 05 min');
});
test('sessionLine', () => {
  const s = { agent: 'claude', sessionId: 'x', cwd: '/Users/mip/Documents/GitHub/caffeinate-app', startedAt: 1000 };
  assert.equal(sessionLine(s, 1720), 'Claude Code · caffeinate-app · seit 12 min');
  assert.equal(sessionLine({ ...s, cwd: '' }, 1720), 'Claude Code · seit 12 min');
});
test('summarize Überschriften', () => {
  assert.equal(summarize([], true).headline, 'Pausiert');
  assert.equal(summarize([], false).headline, 'Ruhig – kein Agent arbeitet');
  assert.equal(summarize([{}], false).headline, 'Wach – 1 Agent arbeitet');
  assert.deepEqual(summarize([{}, {}], false), { state: 'awake', headline: 'Wach – 2 Agents arbeiten', count: 2 });
});
test('trayMenu: Sessions deaktiviert, dann Trenner, Pause, Öffnen', () => {
  const m = trayMenu([{ agent: 'opencode', sessionId: 'a', cwd: '/w/website', startedAt: 0 }], false, 180, actions);
  assert.deepEqual(m.map((i) => i.label ?? i.type),
    ['OpenCode · website · seit 3 min', 'separator', 'Pausieren', 'Agent Awake öffnen …']);
  assert.equal(m[0].enabled, false);
  assert.equal(m[2].click, actions.togglePause);
  assert.equal(m[3].click, actions.openWindow);
  assert.equal(trayMenu([], true, 0, actions)[0].label, 'Fortsetzen');
});
