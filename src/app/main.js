import { normalizeConfig } from '../lib/config.js';
import { trayMenu } from '../lib/status.js';
import { installCore, coreVersion, readConfig, writeConfig, runStatus } from './desktop-io.js';
import { AGENTS, detectAgent, enableAgent, disableAgent, removeEverything } from './integrations.js';
import { ASSET_VERSION, HOOK_SCRIPT, OPENCODE_PLUGIN } from './generated/assets.js';
import { buildViewModel, render, renderMessage } from './view.js';
import { drawAppIcon, drawTrayIcon } from './icons.js';

const INTERVAL_MS = 3000;
const PERMISSIONS = ['full-access', 'menu-bar', 'notifications'];
const OUTSIDE = 'Diese Seite funktioniert nur als installierte App. Öffne sie in der Claude-Desktop-App und wähle „Als App installieren“.';
const WELCOME = 'Agent Awake hält den Mac wach, solange Claude Code, Antigravity oder OpenCode arbeiten.';

const root = document.getElementById('app');

async function showOutside(desktop) {
  const available = (await desktop?.install?.state()) === 'available';
  renderMessage(root, {
    text: OUTSIDE,
    action: available && {
      label: 'Als App installieren',
      onClick: () => desktop.install.request().catch(console.error),
    },
  });
}

function startApp(desktop) {
  let agents = {};
  let stale = true; // beim nächsten Durchlauf neu erkennen
  let running = false;
  let timer;
  let view;
  let config = normalizeConfig(null);
  let sessions = [];
  let actionError = null;
  let pollError = null;
  let confirmRemove = false;
  let lastState = null;
  let lastView = '';
  let lastTray = '';
  let queue = Promise.resolve();

  // Alle Zugriffe laufen nacheinander, damit sich Abfrage und Aktionen nicht überholen.
  const enqueue = (task) => (queue = queue.then(task).catch(console.error));

  const granted = async (name) => (await desktop.permissions.state(name)) === 'granted';

  const handlers = {
    togglePause: () => act(() => patchConfig((current) => ({ paused: !current.paused }))),
    toggleAgent: (id, on) =>
      act(() => (on ? enableAgent(desktop, id, { opencodePlugin: OPENCODE_PLUGIN }) : disableAgent(desktop, id))),
    repair: (id) => act(() => enableAgent(desktop, id, { opencodePlugin: OPENCODE_PLUGIN })),
    setConfig: (patch) => {
      // Die Anfrage muss direkt aus dem Klick kommen.
      const ask = patch.notifications ? desktop.permissions.request(['notifications']) : null;
      act(async () => {
        if (ask && (await ask).notifications !== 'granted') {
          throw new Error('Mitteilungen sind für diese App nicht erlaubt.');
        }
        await patchConfig(() => patch);
      });
    },
    askRemove: () => { confirmRemove = true; draw(); },
    cancelRemove: () => { confirmRemove = false; draw(); },
    confirmRemove: () => enqueue(remove),
  };
  const menuActions = {
    togglePause: handlers.togglePause,
    openWindow: () => desktop.window.show().catch(console.error),
  };

  async function patchConfig(change) {
    const current = await readConfig(desktop);
    await writeConfig(desktop, normalizeConfig({ ...current, ...change(current) }));
  }

  function act(task) {
    enqueue(async () => {
      if (!running) return;
      actionError = null;
      try {
        await task();
      } catch (error) {
        actionError = error.message;
      }
      stale = true;
      lastView = ''; // Schalter auf den echten Zustand zurücksetzen
      await refresh();
    });
  }

  function draw(now = Math.floor(Date.now() / 1000)) {
    view = buildViewModel({
      sessions, paused: config.paused, config, agents,
      nowSec: now, error: actionError ?? pollError, confirmRemove,
    });
    const key = JSON.stringify(view);
    // Während einer Eingabe nicht neu aufbauen.
    if (key === lastView || document.activeElement?.type === 'number') return;
    lastView = key;
    render(root, view, handlers);
  }

  async function updateTray(now) {
    const badge = view.state !== 'paused' && sessions.length ? String(sessions.length) : '';
    await desktop.app.dock.setBadge(badge).catch(console.error);
    if (!(await granted('menu-bar'))) return;
    const menu = trayMenu(sessions, config.paused, now, menuActions);
    const key = JSON.stringify([view.state, badge, menu]);
    if (key === lastTray) return;
    await desktop.tray.set({ icon: drawTrayIcon(view.state), title: badge, toolTip: view.headline, menu });
    lastTray = key;
  }

  async function notify() {
    const previous = lastState;
    lastState = view.state;
    const woke = previous === 'idle' && view.state === 'awake';
    const slept = previous === 'awake' && view.state === 'idle';
    if (!(woke || slept) || !config.notifications || !(await granted('notifications'))) return;
    await desktop.notification.show({
      body: woke
        ? `Mac wird wach gehalten – ${view.headline}`
        : 'Kein Agent arbeitet mehr – der Mac schläft wieder normal.',
    });
  }

  async function refresh() {
    if (!running) return;
    const now = Math.floor(Date.now() / 1000);
    try {
      config = await readConfig(desktop);
      if (stale) {
        const entries = [];
        for (const id of AGENTS) {
          entries.push([id, await detectAgent(desktop, id, { version: ASSET_VERSION })
            .catch((error) => ({ state: 'error', message: error.message }))]);
        }
        agents = Object.fromEntries(entries);
        stale = false;
      }
      sessions = await runStatus(desktop);
      pollError = null;
    } catch (error) {
      pollError = error.message;
    }
    draw(now);
    await updateTray(now).catch(console.error);
    await notify().catch(console.error);
  }

  function poll() {
    enqueue(refresh).then(() => {
      if (running) timer = setTimeout(poll, INTERVAL_MS);
    });
  }

  async function remove() {
    if (!running) return;
    running = false;
    clearTimeout(timer);
    let error = null;
    try {
      await removeEverything(desktop);
    } catch (failure) {
      error = failure.message;
    }
    await desktop.tray.remove().catch(console.error);
    await desktop.app.dock.setBadge('').catch(console.error);
    showSetup(desktop, error);
  }

  running = true;
  poll();
}

// Schreibt Skript und Konfiguration; ein veraltetes OpenCode-Plugin wird erneuert.
async function install(desktop) {
  await installCore(desktop, { script: HOOK_SCRIPT, version: ASSET_VERSION });
  const { state } = await detectAgent(desktop, 'opencode', { version: ASSET_VERSION });
  if (state === 'partial') await enableAgent(desktop, 'opencode', { opencodePlugin: OPENCODE_PLUGIN });
}

function showSetup(desktop, error = null) {
  renderMessage(root, {
    text: WELCOME,
    error,
    action: {
      label: 'Einrichten',
      onClick: async () => {
        try {
          const states = await desktop.permissions.request(PERMISSIONS);
          if (states['full-access'] !== 'granted') {
            throw new Error('Ohne vollen Zugriff kann Agent Awake nichts einrichten. Die Rechte findest du im Menü der App unter „Berechtigungen“.');
          }
          await install(desktop);
          startApp(desktop);
        } catch (failure) {
          showSetup(desktop, failure.message);
        }
      },
    },
  });
}

async function boot() {
  const desktop = await globalThis.claude?.use?.('desktop');
  if (!desktop?.fs) return showOutside(desktop);
  desktop.app.dock.setIcon(drawAppIcon()).catch(console.error);
  // Immer dieselben Werte, sonst lädt die Seite endlos neu.
  desktop.window
    .setOptions({ titleBarStyle: 'hiddenInset', dragHeight: 36, vibrancy: 'under-window', width: 460, height: 640 })
    .catch(console.error);

  if ((await desktop.permissions.state('full-access')) !== 'granted') return showSetup(desktop);
  try {
    const installed = await coreVersion(desktop);
    if (installed === null) return showSetup(desktop);
    if (installed !== ASSET_VERSION) await install(desktop);
  } catch (error) {
    return showSetup(desktop, error.message);
  }
  startApp(desktop);
}

boot().catch((error) => renderMessage(root, { text: OUTSIDE, error: error.message }));
