const SCRIPT = '"$HOME/.agent-awake/bin/agent-awake"';
const MARK = '/.agent-awake/bin/agent-awake';

export function hookCommand(action, agent) {
  return `[ -x ${SCRIPT} ] && ${SCRIPT} ${action} ${agent} || true`;
}

export function isOurCommand(cmd) {
  return typeof cmd === 'string' && cmd.includes(MARK);
}
