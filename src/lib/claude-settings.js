import { hookCommand, isOurCommand } from './hook-command.js';

export const CLAUDE_EVENTS = {
  UserPromptSubmit: 'start',
  PostToolUse: 'beat',
  Notification: 'beat',
  Stop: 'stop',
  StopFailure: 'stop',
  SessionEnd: 'stop',
};

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isOurHandler = (h) => isOurCommand(h?.command);
const hasOurHandler = (g) => Array.isArray(g?.hooks) && g.hooks.some(isOurHandler);

// Entfernt eigene Handler. Gelöscht wird nur, was erst dadurch leer wird.
export function removeClaudeHooks(settings) {
  const result = structuredClone(settings);
  if (!isObject(result.hooks)) return result;
  let removed = false;
  for (const [event, groups] of Object.entries(result.hooks)) {
    if (!Array.isArray(groups) || !groups.some(hasOurHandler)) continue;
    removed = true;
    const kept = groups.flatMap((group) => {
      if (!hasOurHandler(group)) return [group];
      const hooks = group.hooks.filter((h) => !isOurHandler(h));
      return hooks.length ? [{ ...group, hooks }] : [];
    });
    if (kept.length) result.hooks[event] = kept;
    else delete result.hooks[event];
  }
  if (removed && Object.keys(result.hooks).length === 0) delete result.hooks;
  return result;
}

export function addClaudeHooks(settings) {
  const result = removeClaudeHooks(settings);
  result.hooks ??= {};
  if (!isObject(result.hooks)) throw new Error('Unerwartete Struktur: "hooks" ist kein Objekt.');
  for (const [event, action] of Object.entries(CLAUDE_EVENTS)) {
    result.hooks[event] ??= [];
    if (!Array.isArray(result.hooks[event])) {
      throw new Error(`Unerwartete Struktur: "hooks.${event}" ist keine Liste.`);
    }
    const group = { hooks: [{ type: 'command', command: hookCommand(action, 'claude'), timeout: 5 }] };
    result.hooks[event].push(event === 'PostToolUse' ? { matcher: '*', ...group } : group);
  }
  return result;
}

export function claudeHooksState(settings) {
  const events = isObject(settings?.hooks) ? settings.hooks : {};
  const groupsOf = (event) => (Array.isArray(events[event]) ? events[event] : []);
  if (!Object.keys(events).some((event) => groupsOf(event).some(hasOurHandler))) return 'absent';
  const complete = Object.entries(CLAUDE_EVENTS).every(([event, action]) =>
    groupsOf(event).some(
      (g) =>
        (event !== 'PostToolUse' || g.matcher === '*') &&
        g.hooks?.some((h) => h.command === hookCommand(action, 'claude')),
    ),
  );
  return complete ? 'active' : 'partial';
}
