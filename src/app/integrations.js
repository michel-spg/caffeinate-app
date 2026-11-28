import { addClaudeHooks, removeClaudeHooks, claudeHooksState } from '../lib/claude-settings.js';
import { addAntigravityHooks, removeAntigravityHooks, antigravityHooksState } from '../lib/antigravity-hooks.js';
import { isDeepEqual } from '../lib/equal.js';
import { readJsonFile, writeJsonFile, parentDir } from './desktop-io.js';
import {
  AA_HOME, SCRIPT_SHELL, CLAUDE_DIR, CLAUDE_SETTINGS, GEMINI_DIRS, AG_HOOKS, OPENCODE_DIRS, OPENCODE_PLUGIN,
} from './paths.js';

export const AGENTS = ['claude', 'antigravity', 'opencode'];

const JSON_AGENTS = {
  claude: {
    dirs: [CLAUDE_DIR], file: CLAUDE_SETTINGS,
    add: addClaudeHooks, remove: removeClaudeHooks, state: claudeHooksState,
  },
  antigravity: {
    dirs: GEMINI_DIRS, file: AG_HOOKS,
    add: addAntigravityHooks, remove: removeAntigravityHooks, state: antigravityHooksState,
  },
};

// Die App kennt die Shell-Umgebung nicht, deshalb fragt sie eine Login-Shell.
async function opencodePaths(desktop) {
  let xdg = '';
  try {
    const { stdout } = await desktop.childProcess.exec(`/bin/zsh -lc 'printf %s "$XDG_CONFIG_HOME"'`, { timeout: 5000 });
    xdg = stdout.split('\n').pop().trim().replace(/\/+$/, '');
  } catch {
    // Standardpfad
  }
  if (!xdg.startsWith('/')) return { dirs: OPENCODE_DIRS, plugin: OPENCODE_PLUGIN };
  return { dirs: [`${xdg}/opencode`, ...OPENCODE_DIRS], plugin: `${xdg}/opencode/plugins/agent-awake.js` };
}

async function anyExists(desktop, paths) {
  for (const path of paths) {
    if (await desktop.fs.exists(path)) return true;
  }
  return false;
}

async function readConfigFile(desktop, file) {
  const result = await readJsonFile(desktop, file);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

export async function detectAgent(desktop, agent, { version }) {
  if (agent === 'opencode') {
    const { dirs, plugin } = await opencodePaths(desktop);
    if (!(await anyExists(desktop, dirs))) return { state: 'missing' };
    if (!(await desktop.fs.exists(plugin))) return { state: 'available' };
    const text = await desktop.fs.readFile(plugin, 'utf8');
    const current = text.split('\n').some((line) => line.trim() === `// agent-awake-version: ${version}`);
    return { state: current ? 'active' : 'partial' };
  }
  const spec = JSON_AGENTS[agent];
  if (!(await anyExists(desktop, spec.dirs))) return { state: 'missing' };
  const result = await readJsonFile(desktop, spec.file);
  if (!result.ok) return { state: 'error', message: result.error };
  const state = spec.state(result.value ?? {});
  return { state: state === 'absent' ? 'available' : state };
}

export async function enableAgent(desktop, agent, { opencodePlugin }) {
  if (agent === 'opencode') {
    const { plugin } = await opencodePaths(desktop);
    await desktop.fs.mkdir(parentDir(plugin), { recursive: true });
    await desktop.fs.writeFile(plugin, opencodePlugin, 'utf8');
    return;
  }
  const spec = JSON_AGENTS[agent];
  const current = (await readConfigFile(desktop, spec.file)) ?? {};
  await writeJsonFile(desktop, spec.file, spec.add(current));
}

export async function disableAgent(desktop, agent) {
  if (agent === 'opencode') {
    const { plugin } = await opencodePaths(desktop);
    if (await desktop.fs.exists(plugin)) await desktop.shell.trashItem(plugin);
    return;
  }
  const spec = JSON_AGENTS[agent];
  const current = await readConfigFile(desktop, spec.file);
  if (current === null) return;
  const next = spec.remove(current);
  if (!isDeepEqual(current, next)) await writeJsonFile(desktop, spec.file, next);
}

export async function removeEverything(desktop) {
  const problems = [];
  for (const agent of AGENTS) {
    try {
      const { state, message } = await detectAgent(desktop, agent, { version: '' });
      if (state === 'error') problems.push(message);
      if (state === 'active' || state === 'partial') await disableAgent(desktop, agent);
    } catch (error) {
      problems.push(error.message);
    }
  }
  await desktop.childProcess.exec(`${SCRIPT_SHELL} stop-all`, { timeout: 5000 });
  if (await desktop.fs.exists(AA_HOME)) await desktop.shell.trashItem(AA_HOME);
  if (problems.length) throw new Error(`Nicht alles ließ sich entfernen: ${problems.join(' ')}`);
}
