// agent-awake-version: __VERSION__
// Meldet Beginn, Aktivität und Ende der Arbeit an das agent-awake-Skript.
// Nur ein Export: OpenCode lädt jede exportierte Funktion als Plugin.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const AgentAwake = async ({ $ }) => {
  const script = join(homedir(), '.agent-awake/bin/agent-awake');

  const call = async (action, id) => {
    if (!id || !existsSync(script)) return;
    try {
      await $`${script} ${action} opencode`
        .env({ ...process.env, AGENT_AWAKE_SESSION: id, AGENT_AWAKE_PID: String(process.pid) })
        .quiet()
        .nothrow();
    } catch {
      // Agent Awake darf OpenCode nie stören.
    }
  };

  return {
    event: async ({ event }) => {
      const id = event.properties?.sessionID ?? event.properties?.info?.id;
      if (event.type === 'session.status') {
        const status = event.properties?.status?.type ?? event.properties?.status;
        if (status === 'busy') await call('start', id);
        else if (status === 'idle') await call('stop', id);
      } else if (['session.idle', 'session.deleted', 'session.error'].includes(event.type)) {
        await call('stop', id);
      }
    },
    'tool.execute.after': async (input) => call('beat', input?.sessionID),
  };
};
