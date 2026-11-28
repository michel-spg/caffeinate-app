export const AGENT_LABELS = { claude: 'Claude Code', antigravity: 'Antigravity', opencode: 'OpenCode' };

export function parseStatus(stdout) {
  let list;
  try {
    list = JSON.parse(stdout);
  } catch {
    return [];
  }
  return Array.isArray(list) ? list.filter((s) => s?.agent && s?.sessionId) : [];
}

export function formatDuration(seconds) {
  if (seconds < 60) return '<1 min';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

export function sessionLine(session, nowSec) {
  const project = session.cwd?.split('/').filter(Boolean).pop();
  return [
    AGENT_LABELS[session.agent] ?? session.agent,
    project,
    `seit ${formatDuration(nowSec - session.startedAt)}`,
  ].filter(Boolean).join(' · ');
}

export function summarize(sessions, paused) {
  const count = sessions.length;
  if (paused) return { state: 'paused', headline: 'Pausiert', count };
  if (count === 0) return { state: 'idle', headline: 'Ruhig – kein Agent arbeitet', count };
  const who = count === 1 ? 'Agent arbeitet' : 'Agents arbeiten';
  return { state: 'awake', headline: `Wach – ${count} ${who}`, count };
}

export function trayMenu(sessions, paused, nowSec, actions) {
  const lines = sessions.map((s) => ({ label: sessionLine(s, nowSec), enabled: false }));
  return [
    ...lines,
    ...(lines.length ? [{ type: 'separator' }] : []),
    { label: paused ? 'Fortsetzen' : 'Pausieren', click: actions.togglePause },
    { label: 'Agent Awake öffnen …', click: actions.openWindow },
  ];
}
