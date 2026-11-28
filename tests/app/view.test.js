import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildViewModel } from '../../src/app/view.js';
import { DEFAULT_CONFIG } from '../../src/lib/config.js';

const base = {
  sessions: [], paused: false, config: DEFAULT_CONFIG, nowSec: 720, error: null,
  agents: { claude: { state: 'active' }, antigravity: { state: 'available' }, opencode: { state: 'partial' } },
};

test('ViewModel: Überschrift, Sessions, Agent-Texte', () => {
  const vm = buildViewModel({ ...base, sessions: [{ agent: 'claude', sessionId: 's', cwd: '/x/caffeinate-app', startedAt: 0 }] });
  assert.equal(vm.headline, 'Wach – 1 Agent arbeitet');
  assert.equal(vm.state, 'awake');
  assert.deepEqual(vm.sessionLines, ['Claude Code · caffeinate-app · seit 12 min']);
  assert.deepEqual(vm.agents.map((a) => [a.label, a.stateText, a.enabled, a.canRepair]), [
    ['Claude Code', 'aktiv', true, false], ['Antigravity', 'verfügbar', false, false], ['OpenCode', 'weicht ab', true, true]]);
  assert.equal(vm.pauseLabel, 'Pausieren');
});

test('ViewModel: Agent mit Fehler zeigt Meldung, Schalter gesperrt', () => {
  const vm = buildViewModel({
    ...base, paused: true,
    agents: { claude: { state: 'error', message: 'kaputt' }, antigravity: { state: 'missing' }, opencode: { state: 'active' } },
  });
  assert.deepEqual(vm.agents.map((a) => [a.stateText, a.toggleDisabled]),
    [['kaputt', true], ['nicht gefunden', true], ['aktiv', false]]);
  assert.equal(vm.pauseLabel, 'Fortsetzen');
});
