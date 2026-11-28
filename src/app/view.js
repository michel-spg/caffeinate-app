import { AGENT_LABELS, sessionLine, summarize } from '../lib/status.js';
import { AGENTS } from './integrations.js';

const STATE_TEXT = { missing: 'nicht gefunden', available: 'verfügbar', active: 'aktiv', partial: 'weicht ab' };

export function buildViewModel({ sessions, paused, config, agents, nowSec, error, confirmRemove = false }) {
  const { state, headline } = summarize(sessions, paused);
  return {
    state,
    headline,
    sessionLines: sessions.map((s) => sessionLine(s, nowSec)),
    pauseLabel: paused ? 'Fortsetzen' : 'Pausieren',
    agents: AGENTS.map((id) => {
      const agent = agents[id] ?? { state: 'missing' };
      return {
        id,
        label: AGENT_LABELS[id],
        stateText: agent.state === 'error' ? agent.message : STATE_TEXT[agent.state],
        enabled: agent.state === 'active' || agent.state === 'partial',
        canRepair: agent.state === 'partial',
        toggleDisabled: agent.state === 'missing' || agent.state === 'error',
      };
    }),
    config,
    error,
    confirmRemove,
  };
}

// Werte von außen landen ausschließlich über textContent im DOM.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}

const button = (label, onclick, className = '') => el('button', { type: 'button', textContent: label, onclick, className });

function toggle(id, checked, onChange, disabled = false) {
  const input = el('input', { type: 'checkbox', id, checked, disabled, className: 'switch' });
  input.onchange = () => onChange(input.checked);
  return input;
}

const row = (id, label, ...controls) =>
  el('div', { className: 'row' }, el('label', { htmlFor: id, textContent: label }), ...controls);

export function renderMessage(root, { text, action, error }) {
  root.replaceChildren(
    el('section', { className: 'welcome' },
      el('h1', { textContent: 'Agent Awake' }),
      el('p', { textContent: text }),
      error && el('p', { className: 'error', role: 'alert', textContent: error }),
      action && button(action.label, action.onClick, 'primary'),
    ),
  );
}

export function render(root, vm, handlers) {
  const status = el('section', {},
    el('h1', { className: `status ${vm.state}`, textContent: vm.headline }),
    el('ul', {}, ...vm.sessionLines.map((line) => el('li', { textContent: line }))),
    el('div', { className: 'end' }, button(vm.pauseLabel, handlers.togglePause)),
  );

  const agents = el('section', {},
    el('h2', { textContent: 'Agents' }),
    ...vm.agents.map((agent) => {
      const id = `agent-${agent.id}`;
      return row(id, agent.label,
        el('span', { className: 'state', textContent: agent.stateText }),
        agent.canRepair && button('Reparieren', () => handlers.repair(agent.id)),
        toggle(id, agent.enabled, (on) => handlers.toggleAgent(agent.id, on), agent.toggleDisabled),
      );
    }),
  );

  const timeout = el('input', {
    type: 'number', id: 'timeout', min: 5, max: 240, value: vm.config.inactivityTimeoutMinutes,
  });
  timeout.onchange = () => {
    handlers.setConfig({ inactivityTimeoutMinutes: timeout.value });
    timeout.blur(); // sonst bliebe der Neuaufbau ausgesetzt
  };

  const flag = (key, label) =>
    row(key, label, toggle(key, vm.config[key], (on) => handlers.setConfig({ [key]: on })));

  const remove = vm.confirmRemove
    ? el('div', { className: 'confirm' },
        el('p', { textContent: 'Entfernt die Hooks aus Claude Code und Antigravity, das OpenCode-Plugin, beendet laufende Sessions und verschiebt ~/.agent-awake in den Papierkorb.' }),
        el('div', { className: 'end' },
          button('Abbrechen', handlers.cancelRemove),
          button('Ja, alles entfernen', handlers.confirmRemove, 'danger')))
    : el('div', { className: 'end' }, button('Alles entfernen …', handlers.askRemove));

  const settings = el('section', {},
    el('h2', { textContent: 'Einstellungen' }),
    flag('keepDisplayOn', 'Bildschirm anlassen'),
    flag('onlyOnAC', 'Nur am Netzteil'),
    row('timeout', 'Ohne Lebenszeichen aufgeben nach', timeout, el('span', { textContent: 'min' })),
    flag('notifications', 'Mitteilungen'),
    remove,
  );

  const focused = document.activeElement?.id;
  root.replaceChildren(
    ...[vm.error && el('p', { className: 'error', role: 'alert', textContent: vm.error }), status, agents, settings]
      .filter(Boolean),
  );
  if (focused) document.getElementById(focused)?.focus();
}
