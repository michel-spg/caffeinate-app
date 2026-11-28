// agent-awake-version: __VERSION__
// Plugin für OpenCode 2.x: meldet Beginn, Aktivität und Ende der Arbeit an das agent-awake-Skript.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const ACTIONS = {
  'session.execution.started': 'start',
  'session.step.started': 'beat',
  'session.tool.called': 'beat',
  'session.tool.success': 'beat',
  'session.tool.failed': 'beat',
  'session.execution.succeeded': 'stop',
  'session.execution.failed': 'stop',
  'session.execution.interrupted': 'stop',
  'session.deleted': 'stop',
};

export default {
  id: 'agent-awake',
  setup(ctx) {
    const script = join(homedir(), '.agent-awake/bin/agent-awake');
    const controller = new AbortController();

    // OpenCode läuft als Hintergrunddienst; den Projektordner nennt nur das Event.
    const call = (action, sessionID, directory) =>
      new Promise((resolve) => {
        const child = execFile(
          script,
          [action, 'opencode'],
          {
            cwd: directory && existsSync(directory) ? directory : undefined,
            env: { ...process.env, AGENT_AWAKE_SESSION: sessionID, AGENT_AWAKE_PID: String(process.pid) },
            timeout: 5000,
          },
          () => resolve(),
        );
        child.stdin?.end();
      });

    const listen = async () => {
      for await (const event of ctx.event.subscribe({ signal: controller.signal })) {
        const action = ACTIONS[event.type];
        const sessionID = event.data?.sessionID;
        // "superseded": Ein neuer Lauf derselben Session hat den alten abgelöst.
        if (!action || !sessionID || event.data.reason === 'superseded' || !existsSync(script)) continue;
        // Nacheinander, damit ein stop nie vor seinem start ankommt.
        await call(action, sessionID, event.location?.directory);
      }
    };

    // Nicht abwarten, setup muss zurückkehren. Agent Awake darf OpenCode nie stören.
    listen().catch((error) => {
      if (!controller.signal.aborted) console.error('agent-awake:', error);
    });

    return () => controller.abort();
  },
};
