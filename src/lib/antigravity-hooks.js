import { isDeepEqual } from './equal.js';
import { hookCommand } from './hook-command.js';

export const AG_KEY = 'agent-awake';

const handler = (action) => ({ type: 'command', command: hookCommand(action, 'antigravity'), timeout: 5 });

export function expectedAntigravityEntry() {
  return {
    enabled: true,
    PreInvocation: [handler('start')],
    PostToolUse: [{ matcher: '.*', hooks: [handler('beat')] }],
    Stop: [handler('stop')],
  };
}

export function addAntigravityHooks(hooks) {
  return { ...structuredClone(hooks), [AG_KEY]: expectedAntigravityEntry() };
}

export function removeAntigravityHooks(hooks) {
  const result = structuredClone(hooks);
  delete result[AG_KEY];
  return result;
}

export function antigravityHooksState(hooks) {
  if (hooks?.[AG_KEY] === undefined) return 'absent';
  return isDeepEqual(hooks[AG_KEY], expectedAntigravityEntry()) ? 'active' : 'partial';
}
