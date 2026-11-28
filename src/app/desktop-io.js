import { DEFAULT_CONFIG, normalizeConfig, serializeConfig } from '../lib/config.js';
import { parseStatus } from '../lib/status.js';
import { AA_HOME, SCRIPT, SCRIPT_SHELL, VERSION_FILE, CONFIG_FILE } from './paths.js';

export const parentDir = (path) => path.slice(0, path.lastIndexOf('/'));

async function readText(desktop, path) {
  try {
    return await desktop.fs.readFile(path, 'utf8');
  } catch (error) {
    if (error.message.startsWith('ENOENT')) return null;
    throw error;
  }
}

export async function readJsonFile(desktop, path) {
  let text;
  try {
    text = await readText(desktop, path);
  } catch (error) {
    return { ok: false, error: `${path} lässt sich nicht lesen: ${error.message}` };
  }
  if (text === null) return { ok: true, value: null };
  if (!text.trim()) return { ok: true, value: {} };
  try {
    const value = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value)) return { ok: true, value };
  } catch {
    // unten gemeldet
  }
  return { ok: false, error: `${path} ist kein gültiges JSON – bitte von Hand prüfen.` };
}

export async function writeJsonFile(desktop, path, value) {
  await desktop.fs.mkdir(parentDir(path), { recursive: true });
  const backup = `${path}.agent-awake.bak`;
  if ((await desktop.fs.exists(path)) && !(await desktop.fs.exists(backup))) {
    await desktop.fs.copyFile(path, backup);
  }
  await desktop.fs.writeFile(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

export async function run(desktop, command) {
  const result = await desktop.childProcess.exec(command, { timeout: 5000 });
  if (result.code !== 0) {
    throw new Error(`Befehl fehlgeschlagen (${result.code}): ${command} ${result.stderr ?? ''}`.trim());
  }
  return result.stdout;
}

export async function installCore(desktop, { script, version }) {
  await desktop.fs.mkdir(parentDir(SCRIPT), { recursive: true });
  await desktop.fs.mkdir(`${AA_HOME}/sessions`, { recursive: true });
  // Neue Datei statt Überschreiben: laufende Wächter lesen noch die alte.
  await desktop.fs.writeFile(`${SCRIPT}.new`, script, 'utf8');
  await desktop.fs.rename(`${SCRIPT}.new`, SCRIPT);
  await run(desktop, `chmod 755 ${SCRIPT_SHELL}`);
  await desktop.fs.writeFile(VERSION_FILE, version, 'utf8');
  if (!(await desktop.fs.exists(CONFIG_FILE))) await writeConfig(desktop, DEFAULT_CONFIG);
}

export async function coreVersion(desktop) {
  return (await readText(desktop, VERSION_FILE))?.trim() ?? null;
}

export async function readConfig(desktop) {
  const result = await readJsonFile(desktop, CONFIG_FILE);
  return normalizeConfig(result.ok ? result.value : null);
}

export async function writeConfig(desktop, config) {
  await desktop.fs.mkdir(AA_HOME, { recursive: true });
  await desktop.fs.writeFile(CONFIG_FILE, serializeConfig(config), 'utf8');
}

export async function runStatus(desktop) {
  return parseStatus(await run(desktop, `${SCRIPT_SHELL} status`));
}
