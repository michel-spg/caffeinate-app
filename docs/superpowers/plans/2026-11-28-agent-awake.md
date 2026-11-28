# Agent Awake – Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein Hook-Skript hält den Mac per `caffeinate` wach, solange Claude Code, Antigravity oder OpenCode arbeiten. Eine Mac-App, gebaut als Claude-Artefakt, richtet das ein, zeigt den Status und bietet die Einstellungen.

**Architecture:** Bauweise B aus dem Spec. Ein Bash-Skript (`~/.agent-awake/bin/agent-awake`) wird von den Agent-Hooks bzw. vom OpenCode-Plugin aufgerufen. Bei `start` startet es einen losgelösten Wächter und dazu `caffeinate -w <Wächter>`. Die App ist eine einzelne HTML-Seite mit der `desktop`-Capability. Sie installiert Skript, Hooks und Plugin, liest `agent-awake status` und schreibt `config.json`. Reine Logik liegt in `src/lib/`, Desktop-Zugriffe in `src/app/` und nehmen das `desktop`-Objekt als Parameter, damit sie mit einem Fake testbar sind.

**Tech Stack:** Bash (macOS-Bordmittel), Node ≥ 20 (ESM, `node:test`), `bats` (Tests für das Skript), `esbuild` (Bundle in eine HTML-Datei), Claude-Artefakt-Desktop-API (Runtime-Contract 0.2.99).

**Spec:** `docs/superpowers/specs/2026-11-28-agent-awake-design.md`

## Global Constraints

- Das Hook-Skript nutzt nur macOS-Bordmittel: `bash`, `ps`, `kill`, `date`, `touch`, `sed`, `caffeinate`, `pmset`. **Kein `jq`, kein Node, kein Python.**
- Das Skript muss mit **macOS `/bin/bash` 3.2** laufen: keine assoziativen Arrays, kein `mapfile`/`readarray`, kein `${x,,}`/`${x^^}`, kein `&>>`, kein `wait -n`.
- Die Tests für das Skript laufen unter macOS **und** Linux (Cowork-VM). Deshalb nur portable Aufrufe (`ps -o ppid= -p`, `ps -o comm= -p`, `ps -o command= -p`, `date -r <datei> +%s`, `touch -t`). Mac-spezifische Befehle laufen über Env-Variablen (siehe Task 1).
- Bei jedem Aufruf aus einem Hook (`start`, `beat`, `stop`, unbekannte Befehle) gilt: **Exit 0, nichts auf stdout, Rückkehr < 200 ms.** stdout schreiben nur `status`, `version` und `_resolve`.
- Zustandsordner: `~/.agent-awake/` mit `bin/agent-awake`, `config.json`, `version`, `sessions/`, `locks/`, `log` (Log auf 100 KB begrenzt).
- Config-Standardwerte: `paused:false`, `keepDisplayOn:false`, `inactivityTimeoutMinutes:30`, `onlyOnAC:false`, `notifications:false`.
- caffeinate-Flags: `-i`, mit `keepDisplayOn` → `-di`. Immer `-w <Wächter-PID>`.
- Hook-Befehl, immer abgesichert: `[ -x "$HOME/.agent-awake/bin/agent-awake" ] && "$HOME/.agent-awake/bin/agent-awake" <action> <agent> || true`
- Eigene Einträge erkennt man an der Zeichenfolge `/.agent-awake/bin/agent-awake` im Befehl. Nur diese werden angefasst.
- Vor der ersten Änderung an einer fremden Konfigurationsdatei: Sicherung `<datei>.agent-awake.bak`. Eine schon vorhandene Sicherung wird nie überschrieben.
- Fremde JSON-Dateien, die ungültig sind, werden **nie** geschrieben. Die App meldet den Fehler.
- App-Titel `Agent Awake`, Oberfläche auf Deutsch, Texte genau wie in den Tasks angegeben.
- Artefakt-Manifest: `{"permissions": ["full-access", "menu-bar", "notifications"]}`. Capability `{desktop: {}}`.
- Werte von außen (Pfade, Session-IDs) nur per `textContent` ins DOM, nie über `innerHTML`.
- Commit-Nachrichten enden mit den Attribution-Zeilen aus der Session.

## Review Focus

1. **Eigene Hooks des Nutzers** in `~/.claude/settings.json`, auch auf denselben Events wie `Stop`, bleiben beim Ein- und Ausschalten erhalten. Wiederholtes Einschalten dupliziert nichts. → Tests in Task 4.
2. **Konfigurationsdatei fehlt, ist leer oder enthält ungültiges JSON.** Fehlt sie: anlegen. Leer: als `{}` behandeln. Ungültig: nichts schreiben, Fehlermeldung zeigen. → Tests in Task 8.
3. **Schnell wiederholte oder gleichzeitige `start`-Aufrufe derselben Session** (Antigravity feuert `PreInvocation` vor jedem Modellaufruf) ergeben genau ein `caffeinate`. → Test in Task 1.
4. **Veraltete Marker nach Neustart oder wiederverwendete PIDs:** `status` räumt tote Marker auf, und `stop` beendet nie einen fremden Prozess. → Tests in Task 1 und Task 2.
5. **Hook feuert, obwohl `~/.agent-awake` fehlt** (vor dem Einrichten oder nach „Alles entfernen“): kein Fehler, keine Ausgabe, Exit 0. → Test in Task 4.

---

## Dateistruktur

```
package.json                         # Skripte, devDependencies (bats, esbuild), "type": "module"
.gitignore                           # node_modules, dist/, src/app/generated/
hooks/agent-awake                    # Hook-Skript (Bash), enthält __VERSION__
integrations/opencode/agent-awake.js # OpenCode-Plugin, enthält __VERSION__
src/lib/hook-command.js              # hookCommand(), isOurCommand()
src/lib/claude-settings.js           # Claude-Code-Hooks zusammenführen/entfernen/prüfen
src/lib/antigravity-hooks.js         # Antigravity-hooks.json bearbeiten
src/lib/config.js                    # Standardwerte, normalisieren, serialisieren
src/lib/status.js                    # Status parsen, Texte, Zusammenfassung, Menüleisten-Menü
src/app/paths.js                     # alle Pfade als Konstanten
src/app/desktop-io.js                # JSON lesen/schreiben mit Sicherung, Kern installieren, Status lesen
src/app/integrations.js              # Agents erkennen, ein- und ausschalten, alles entfernen
src/app/icons.js                     # App-Icon und Menüleisten-Icon (Canvas)
src/app/view.js                      # DOM-Aufbau aus einem View-Model
src/app/main.js                      # Start, Einrichten, Abfrage-Schleife, Menüleiste, Mitteilungen
src/app/index.html                   # HTML-Vorlage mit Manifest und Platzhaltern
src/app/styles.css
src/app/generated/assets.js          # vom Build erzeugt: Skript- und Plugin-Text
scripts/build.mjs                    # erzeugt assets.js und dist/index.html
tests/hook/helpers.bash, *.bats      # Skript-Tests
tests/lib/*.test.js, tests/app/*.test.js, tests/opencode/*.test.js, tests/build.test.js
tests/app/fake-desktop.js            # In-Memory-Fake der Desktop-API
```

---

### Task 1: Hook-Skript – start, stop, status (Grundgerüst)

**Files:**
- Create: `package.json`, `.gitignore`, `hooks/agent-awake`, `tests/hook/helpers.bash`, `tests/hook/start_stop.bats`

**Interfaces:**
- Produces (CLI):
  `agent-awake start|beat|stop <claude|antigravity|opencode>`, `agent-awake status`, `agent-awake stop-all`, `agent-awake version`, intern `agent-awake _watch <marker> <agentPid>`, `agent-awake _resolve <pid>`
- Env-Variablen (nur für Tests/Override): `AGENT_AWAKE_HOME` (Standard `$HOME/.agent-awake`), `AGENT_AWAKE_CAFFEINATE` (`/usr/bin/caffeinate`), `AGENT_AWAKE_POWER_CMD` (`/usr/bin/pmset -g batt`), `AGENT_AWAKE_INTERVAL` (`30`, Sekunden), `AGENT_AWAKE_PS` (`ps`, nur für `_resolve`), `AGENT_AWAKE_PID` (Agent-PID vorgegeben), `AGENT_AWAKE_SESSION` (Session-ID vorgegeben, dann wird stdin nicht gelesen)
- Marker `sessions/<agent>-<sessionId>.json`, eine Zeile JSON:
  `{"agent":"claude","sessionId":"s1","agentPid":123,"watchdogPid":456,"caffeinatePid":789,"startedAt":1764320000,"cwd":"/pfad"}`
- `status` gibt ein JSON-Array dieser Objekte aus (`[]`, wenn leer).

- [ ] **Step 1: `package.json` und `.gitignore` anlegen**

`package.json`: `"name": "agent-awake"`, `"version": "0.1.0"`, `"type": "module"`, `"private": true`, devDependencies `bats@^1.11.0` und `esbuild@^0.25.0`. Scripts: `"test:hook": "bats tests/hook"`, `"test:js": "node --test \"tests/**/*.test.js\""`, `"test": "npm run test:js && npm run test:hook"`, `"build": "node scripts/build.mjs"`. Danach `npm install`.

- [ ] **Step 2: Test-Helfer `tests/hook/helpers.bash` schreiben**

`setup()`:
- `export AGENT_AWAKE_HOME="$BATS_TEST_TMPDIR/aa"` und `AGENT_AWAKE_INTERVAL=1`
- `AGENT_AWAKE_POWER_CMD="cat $BATS_TEST_TMPDIR/power"` mit Dateiinhalt `Now drawing from 'AC Power'`
- `AGENT_AWAKE_CAFFEINATE` zeigt auf einen Fake. Der Fake hängt `"$*"` an `$AGENT_AWAKE_HOME/caffeinate.log` an und wartet, solange der `-w`-Prozess lebt (`kill -0`, alle 0,2 s).
- Fake-Agent: `sleep 600 & AGENT=$!` und `export AGENT_AWAKE_PID=$AGENT`
- `SCRIPT="$BATS_TEST_DIRNAME/../../hooks/agent-awake"`

`teardown()`: `"$SCRIPT" stop-all`, dann `kill $AGENT`.

Helfer: `wait_until <bash-ausdruck>` prüft bis zu 5 s lang alle 0,2 s und schlägt danach fehl. `marker <agent> <sid>` gibt den Pfad zum Marker aus.

- [ ] **Step 3: Fehlschlagende Tests schreiben** (`tests/hook/start_stop.bats`)

```bash
@test "start legt Marker an und startet caffeinate -i -w <Wächter>" {
  run bash -c "echo '{\"session_id\":\"s1\",\"cwd\":\"/tmp/proj\"}' | '$SCRIPT' start claude"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ -f "$(marker claude s1)" ]
  grep -q "\"agentPid\":$AGENT" "$(marker claude s1)"
  grep -q '"cwd":"/tmp/proj"' "$(marker claude s1)"
  wait_until '[ -f "$AGENT_AWAKE_HOME/caffeinate.log" ]'
  grep -Eq '^-i -w [0-9]+$' "$AGENT_AWAKE_HOME/caffeinate.log"
}
@test "start ist idempotent" { # zweimal start s1 → genau 1 Zeile im caffeinate.log, 1 Marker
}
@test "gleichzeitige starts derselben Session ergeben genau ein caffeinate" {
  for i in 1 2 3 4 5; do (echo '{"session_id":"s1"}' | "$SCRIPT" start claude) & done; wait
  sleep 0.5; [ "$(wc -l < "$AGENT_AWAKE_HOME/caffeinate.log")" -eq 1 ]
}
@test "stop entfernt Marker und beendet Wächter und caffeinate" { # caffeinatePid aus Marker lesen, nach stop: Marker weg, wait_until '! kill -0 $pid'
}
@test "status gibt aktive Sessions als JSON-Array aus" { # s1 und s2 starten → output beginnt mit "[", grep -o '"sessionId"' zählt 2
}
@test "status räumt Marker mit totem Wächter auf" { # Marker mit watchdogPid 999999 von Hand schreiben → output "[]", Datei weg
}
@test "keepDisplayOn nutzt -di" { # config.json {"keepDisplayOn": true} → '^-di -w '
}
@test "paused: start tut nichts" { # config {"paused": true} → kein Marker, kein caffeinate.log
}
@test "stop-all beendet alle Sessions" {
}
@test "unbekannter Befehl endet mit 0 und ohne Ausgabe" { run "$SCRIPT" quatsch claude; [ "$status" -eq 0 ]; [ -z "$output" ]
}
@test "start legt fehlende Ordner selbst an" { # AGENT_AWAKE_HOME existiert vorher nicht → Marker wird angelegt
}
```
Die leeren Rümpfe werden genau so ausgefüllt, wie der Kommentar es beschreibt.

- [ ] **Step 4: Tests laufen lassen, sie müssen fehlschlagen**

Run: `npx bats tests/hook/start_stop.bats`
Expected: FAIL (Skript fehlt)

- [ ] **Step 5: `hooks/agent-awake` implementieren**

`#!/bin/bash`, `AGENT_AWAKE_VERSION="__VERSION__"`, `set -u` (kein `-e`). Der Einstieg `main "$@"` leitet stderr ins Log um. Ist das Log größer als 100 KB, wird es vor dem Schreiben geleert. Am Ende steht immer `exit 0`, nur `status`, `version` und `_resolve` geben etwas aus.

Funktionen:
- `json_get <json> <key>` liest einen String-, Zahl- oder Bool-Wert per `sed -nE 's/.*"<key>"[[:space:]]*:[[:space:]]*("([^"]*)"|(true|false|[0-9]+)).*/\2\3/p'`. Es reicht für flache JSON-Objekte.
- `cfg <key> <default>` liest `config.json` über `json_get`.
- `sanitize` ersetzt jedes Zeichen außer `[A-Za-z0-9._-]` durch `_`.
- Sperre: `mkdir "$HOME_DIR/locks/<agent>-<sid>.lock"` mit bis zu 50 Versuchen à 0,02 s, freigeben per `trap … rmdir`. Bekommt ein Aufruf die Sperre nicht, endet er still.
- `cmd_start`:
  1. Bei `paused=true` enden.
  2. Liegt der Marker schon vor und lebt dessen `watchdogPid`: `touch` und enden.
  3. Sonst losgelöst starten: `nohup "$0" _watch "$marker" "$agentPid" </dev/null >/dev/null 2>&1 &`, danach `nohup "$CAFFEINATE" $flags -w "$watchdogPid" </dev/null >/dev/null 2>&1 &`, beide mit `disown`.
  4. Marker schreiben, zuerst in eine temporäre Datei, dann per `mv`.
- `cmd_watch` ist zunächst nur eine Schleife: `sleep $INTERVAL`, enden, sobald der Marker fehlt. Die übrigen Abbruchgründe kommen in Task 2.
- `cmd_stop`: Marker lesen und entfernen, dann den Wächter beenden, aber nur, wenn `ps -o command= -p <pid>` die Zeichenfolge `_watch` enthält.
- `cmd_status`: alle Marker durchgehen, Einträge mit totem Wächter löschen, die übrigen durch Kommas getrennt in `[…]` ausgeben.
- `cmd_stop_all`: für jeden Marker dasselbe wie `cmd_stop`.
- Session-ID: `AGENT_AWAKE_SESSION`, falls gesetzt. Sonst stdin lesen (nur wenn `[ ! -t 0 ]`) und dort `session_id`, ersatzweise `conversationId` nehmen. Fehlt beides: `unknown-<agentPid>`.
- Agent-PID: `AGENT_AWAKE_PID`, sonst `resolve_agent_pid $PPID` (kommt in Task 3; bis dahin `$PPID`).

- [ ] **Step 6: Tests laufen lassen, sie müssen bestehen**

Run: `npx bats tests/hook/start_stop.bats`
Expected: alle Tests PASS

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json .gitignore hooks tests/hook
git commit -m "feat(hook): agent-awake start/stop/status mit Wächter und Sperre"
```

---

### Task 2: Hook-Skript – Abbruchgründe des Wächters und beat

**Files:**
- Modify: `hooks/agent-awake` (`cmd_watch`, `cmd_beat`, `cmd_start`)
- Test: `tests/hook/watchdog.bats`

**Interfaces:**
- Consumes: Marker-Format und Env-Variablen aus Task 1
- Produces: `beat` frischt den Marker per `touch` auf (Inaktivitäts-Uhr)

- [ ] **Step 1: Fehlschlagende Tests schreiben**

```bash
@test "Wächter endet, wenn der Agent-Prozess stirbt" {
  echo '{"session_id":"s1"}' | "$SCRIPT" start claude; kill $AGENT
  wait_until '[ ! -f "$(marker claude s1)" ]'
}
@test "Wächter endet nach dem Inaktivitäts-Timeout" {
  echo '{"session_id":"s1"}' | "$SCRIPT" start claude
  touch -t 202001010000 "$(marker claude s1)"
  wait_until '[ ! -f "$(marker claude s1)" ]'
}
@test "beat frischt den Marker auf" { # touch -t 202001010000; beat; (jetzt - date -r marker +%s) -lt 5
}
@test "Pause beendet laufende Session" { # start; echo '{"paused": true}' > config.json; wait_until Marker weg
}
@test "onlyOnAC: start auf Akku tut nichts" { # config onlyOnAC true; power-Datei "Now drawing from 'Battery Power'" → kein Marker
}
@test "onlyOnAC: Wechsel auf Akku beendet Session" { # Start am Netz, dann power-Datei auf Battery → wait_until Marker weg
}
@test "stop beendet keinen fremden Prozess mit wiederverwendeter PID" {
  sleep 600 & other=$!
  mkdir -p "$AGENT_AWAKE_HOME/sessions"
  echo "{\"agent\":\"claude\",\"sessionId\":\"s9\",\"agentPid\":$AGENT,\"watchdogPid\":$other,\"caffeinatePid\":$other,\"startedAt\":1,\"cwd\":\"/\"}" > "$(marker claude s9)"
  echo '{"session_id":"s9"}' | "$SCRIPT" stop claude
  kill -0 $other; [ ! -f "$(marker claude s9)" ]; kill $other
}
```

- [ ] **Step 2: Tests laufen lassen, sie müssen fehlschlagen**

Run: `npx bats tests/hook/watchdog.bats`
Expected: FAIL (die Wächter-Tests laufen in einen Timeout)

- [ ] **Step 3: Implementieren**

`cmd_watch <marker> <agentPid>` prüft nach jedem `sleep $INTERVAL` der Reihe nach. Die Konfiguration wird in jeder Runde neu gelesen. Trifft eine Bedingung zu: Marker entfernen und enden.
- Marker fehlt → enden (ohne Löschen)
- `! kill -0 agentPid`
- `$(date +%s) - $(date -r marker +%s) > inactivityTimeoutMinutes*60`
- `paused=true`
- `onlyOnAC=true` und `on_battery`

`on_battery`: Die Ausgabe von `$POWER_CMD` enthält `Battery Power`.
`cmd_start` endet zusätzlich sofort, wenn `onlyOnAC=true` und `on_battery`.
`cmd_beat`: Marker vorhanden → `touch`, sonst nichts.

- [ ] **Step 4: Alle Skript-Tests laufen lassen, sie müssen bestehen**

Run: `npx bats tests/hook`
Expected: alle Tests PASS

- [ ] **Step 5: Commit**

```bash
git add hooks/agent-awake tests/hook/watchdog.bats
git commit -m "feat(hook): Wächter beendet bei Agent-Ende, Timeout, Pause und Akku"
```

---

### Task 3: Hook-Skript – Eigenheiten der Agents und Ermittlung der Agent-PID

**Files:**
- Modify: `hooks/agent-awake`
- Test: `tests/hook/agents.bats`

**Interfaces:**
- Produces: `agent-awake _resolve <pid>` gibt die Agent-PID aus. `stop antigravity` mit `"fullyIdle": false` wirkt wie `beat`.

- [ ] **Step 1: Fehlschlagende Tests schreiben**

```bash
@test "Antigravity: conversationId wird Session-ID" { # stdin {"conversationId":"c1"} start antigravity → marker antigravity c1
}
@test "Antigravity: Stop mit fullyIdle false hält wach" { # start c1; stdin {"conversationId":"c1","fullyIdle":false} stop → Marker bleibt
}
@test "Antigravity: Stop mit fullyIdle true beendet" { # … "fullyIdle":true → Marker weg
}
@test "OpenCode: Session-ID aus AGENT_AWAKE_SESSION, stdin wird nicht gelesen" {
  AGENT_AWAKE_SESSION=ses_1 run "$SCRIPT" start opencode </dev/null
  [ -f "$(marker opencode ses_1)" ]
}
@test "gefährliche Session-ID wird bereinigt" {
  echo '{"session_id":"../../evil id"}' | "$SCRIPT" start claude
  [ -f "$AGENT_AWAKE_HOME/sessions/claude-.._.._evil_id.json" ]
  [ "$(find "$BATS_TEST_TMPDIR" -name '*evil*' | wc -l)" -eq 1 ]
}
@test "fehlende Session-ID → unknown-<agentPid>" { # stdin {} → marker claude "unknown-$AGENT"
}
@test "_resolve überspringt Shells und findet den Agent" {
  # Fake-ps-Tabelle: pid ppid comm
  printf '300 200 sh\n200 150 -zsh\n150 100 /bin/bash\n100 1 claude\n' > "$BATS_TEST_TMPDIR/ps.tab"
  AGENT_AWAKE_PS="$BATS_TEST_DIRNAME/fake-ps" run "$SCRIPT" _resolve 300
  [ "$output" = "100" ]
}
@test "_resolve nimmt node als Agent" { # Tabelle 300 100 sh / 100 1 node → 100
}
@test "version gibt die Version aus" { run "$SCRIPT" version; [ "$output" = "__VERSION__" ]
}
```

Zusätzlich anlegen: `tests/hook/fake-ps`. Es beantwortet `-o ppid= -p N` und `-o comm= -p N` aus `$BATS_TEST_TMPDIR/ps.tab`.

- [ ] **Step 2: Tests laufen lassen, sie müssen fehlschlagen**

Run: `npx bats tests/hook/agents.bats`
Expected: FAIL

- [ ] **Step 3: Implementieren**

`resolve_agent_pid <pid>`: Vom gegebenen Prozess aus aufwärts gehen (höchstens 10 Ebenen). Für jeden Prozess `comm` per `$PS_CMD -o comm= -p` lesen, auf den Basisnamen kürzen und ein führendes `-` entfernen. Gehört der Name zu `sh bash zsh dash fish env nohup timeout agent-awake`, eine Ebene höher gehen (`$PS_CMD -o ppid= -p`). Sonst diese PID zurückgeben. Wird PID ≤ 1 erreicht, die Start-PID zurückgeben.

`_resolve` gibt das Ergebnis aus. `cmd_start` nutzt es, wenn `AGENT_AWAKE_PID` fehlt. `cwd` kommt aus dem stdin-Feld `cwd`, sonst `$PWD`. `cmd_stop`: Ist der Agent `antigravity` und `json_get fullyIdle` gleich `false`, wird `cmd_beat` ausgeführt.

- [ ] **Step 4: Alle Skript-Tests laufen lassen, sie müssen bestehen**

Run: `npx bats tests/hook`
Expected: alle Tests PASS

- [ ] **Step 5: Commit**

```bash
git add hooks/agent-awake tests/hook/agents.bats tests/hook/fake-ps
git commit -m "feat(hook): Antigravity/OpenCode-Eingaben, Agent-PID über Prozessbaum"
```

---

### Task 4: Hook-Befehl und Claude-Code-Integration (reine Logik)

**Files:**
- Create: `src/lib/hook-command.js`, `src/lib/claude-settings.js`
- Test: `tests/lib/claude-settings.test.js`, `tests/lib/hook-command.test.js`

**Interfaces:**
- Produces:
  - `hookCommand(action: 'start'|'beat'|'stop', agent: 'claude'|'antigravity'|'opencode'): string` (genauer Text siehe Global Constraints)
  - `isOurCommand(cmd: string): boolean`
  - `CLAUDE_EVENTS = { UserPromptSubmit: 'start', PostToolUse: 'beat', Notification: 'beat', Stop: 'stop', StopFailure: 'stop', SessionEnd: 'stop' }`
  - `addClaudeHooks(settings: object): object`. Gibt ein neues Objekt zurück und verändert das alte nicht. Pro Event wird eine Gruppe `{hooks:[{type:'command', command, timeout:5}]}` angehängt, bei `PostToolUse` zusätzlich `matcher:'*'`. Vorher werden eigene Einträge entfernt, damit nichts doppelt entsteht.
  - `removeClaudeHooks(settings: object): object`. Entfernt eigene Handler. Gruppen, Event-Schlüssel und `hooks` verschwinden, sobald sie leer sind.
  - `claudeHooksState(settings: object): 'active'|'partial'|'absent'`

- [ ] **Step 1: Fehlschlagende Tests schreiben**

```js
test('hookCommand ist abgesichert', () => {
  assert.equal(hookCommand('start', 'claude'),
    '[ -x "$HOME/.agent-awake/bin/agent-awake" ] && "$HOME/.agent-awake/bin/agent-awake" start claude || true');
});
test('abgesicherter Befehl ohne installiertes Skript: Exit 0, keine Ausgabe', () => {
  const home = mkdtempSync(join(tmpdir(), 'aa-'));
  const out = execFileSync('bash', ['-c', hookCommand('start', 'claude')], { env: { HOME: home, PATH: process.env.PATH } });
  assert.equal(out.toString(), '');
});
test('add auf leere Settings erzeugt alle 6 Events', () => {
  const s = addClaudeHooks({});
  assert.deepEqual(Object.keys(s.hooks).sort(), Object.keys(CLAUDE_EVENTS).sort());
  assert.equal(s.hooks.PostToolUse[0].matcher, '*');
  assert.equal(claudeHooksState(s), 'active');
});
test('fremde Hooks und Einstellungen bleiben erhalten', () => {
  const user = { model: 'opus', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say fertig' }] }] } };
  const s = addClaudeHooks(user);
  assert.equal(s.model, 'opus');
  assert.ok(s.hooks.Stop.some(g => g.hooks.some(h => h.command === 'say fertig')));
  assert.deepEqual(removeClaudeHooks(s), user);
  assert.deepEqual(user.hooks.Stop.length, 1); // Eingabe nicht verändert
});
test('zweimal add dupliziert nicht', () => {
  const once = addClaudeHooks({}); assert.deepEqual(addClaudeHooks(once), once);
});
test('remove auf Settings ohne eigene Hooks ändert nichts', () => {
  const s = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'x' }] }] } };
  assert.deepEqual(removeClaudeHooks(s), s);
});
test('state partial, wenn ein Event fehlt', () => {
  const s = addClaudeHooks({}); delete s.hooks.SessionEnd;
  assert.equal(claudeHooksState(s), 'partial');
});
test('state absent bei leeren Settings', () => assert.equal(claudeHooksState({}), 'absent'));
```

- [ ] **Step 2: Tests laufen lassen, sie müssen fehlschlagen**

Run: `node --test tests/lib/`
Expected: FAIL (Module fehlen)

- [ ] **Step 3: Beide Module implementieren** (Signaturen wie oben; `structuredClone` für die Kopie)

- [ ] **Step 4: Tests laufen lassen, sie müssen bestehen**

Run: `node --test tests/lib/`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib tests/lib
git commit -m "feat(lib): Claude-Code-Hooks zusammenführen und entfernen"
```

---

### Task 5: Antigravity-Integration (reine Logik)

**Files:**
- Create: `src/lib/antigravity-hooks.js`
- Test: `tests/lib/antigravity-hooks.test.js`

**Interfaces:**
- Consumes: `hookCommand` aus Task 4
- Produces:
  - `AG_KEY = 'agent-awake'`
  - `expectedAntigravityEntry(): object` →
    `{ enabled: true, PreInvocation: [{type:'command', command: hookCommand('start','antigravity'), timeout: 5}], PostToolUse: [{ matcher: '.*', hooks: [{type:'command', command: hookCommand('beat','antigravity'), timeout: 5}] }], Stop: [{type:'command', command: hookCommand('stop','antigravity'), timeout: 5}] }`
  - `addAntigravityHooks(hooks: object): object`, `removeAntigravityHooks(hooks: object): object`, `antigravityHooksState(hooks: object): 'active'|'partial'|'absent'`

- [ ] **Step 1: Fehlschlagende Tests schreiben**

```js
test('add setzt eigenen Schlüssel, andere bleiben', () => {
  const user = { 'my-linter': { PostToolUse: [] } };
  const h = addAntigravityHooks(user);
  assert.deepEqual(h[AG_KEY], expectedAntigravityEntry());
  assert.deepEqual(h['my-linter'], user['my-linter']);
  assert.equal(antigravityHooksState(h), 'active');
});
test('remove löscht nur den eigenen Schlüssel', () => {
  const user = { 'my-linter': {} };
  assert.deepEqual(removeAntigravityHooks(addAntigravityHooks(user)), user);
});
test('state partial bei veraltetem Eintrag', () => {
  assert.equal(antigravityHooksState({ [AG_KEY]: { enabled: true } }), 'partial');
});
test('state absent ohne Schlüssel', () => assert.equal(antigravityHooksState({}), 'absent'));
```

- [ ] **Step 2: Tests laufen lassen, sie müssen fehlschlagen.** Run: `node --test tests/lib/antigravity-hooks.test.js`. Expected: FAIL
- [ ] **Step 3: Implementieren**
- [ ] **Step 4: Tests laufen lassen, sie müssen bestehen.** Run: `node --test tests/lib/`. Expected: PASS
- [ ] **Step 5: Commit** – `git commit -m "feat(lib): Antigravity-hooks.json bearbeiten"`

---

### Task 6: OpenCode-Plugin

**Files:**
- Create: `integrations/opencode/agent-awake.js`
- Test: `tests/opencode/plugin.test.js`

**Interfaces:**
- Produces: Eine Datei, die genau einen benannten Export hat: `export const AgentAwake = async ({ $ }) => hooks`. **Keine weiteren Exporte**, weil OpenCode jede exportierte Funktion als Plugin lädt. Die erste Zeile lautet `// agent-awake-version: __VERSION__`.
- Verhalten von `hooks`:
  - `event({event})`: Bei `session.status` mit Status busy (`status === 'busy'` oder `status?.type === 'busy'`) wird `start` aufgerufen. Bei `session.status` idle, `session.idle`, `session.deleted` und `session.error` wird `stop` aufgerufen. Die Session-ID kommt aus `event.properties.sessionID`.
  - `'tool.execute.after'(input)`: ruft `beat` mit `input.sessionID` auf.
  - Jeder Aufruf: `` $`${script} ${action} opencode`.env({ ...process.env, AGENT_AWAKE_SESSION: id, AGENT_AWAKE_PID: String(process.pid) }).quiet().nothrow() ``. Er wird übersprungen, wenn das Skript nicht existiert (`existsSync`) oder keine ID vorliegt. Fehler werden geschluckt.
  - `script = join(homedir(), '.agent-awake/bin/agent-awake')`

- [ ] **Step 1: Fehlschlagende Tests schreiben**

Fake-`$`: eine Tagged-Template-Funktion. Sie speichert pro Aufruf `{cmd, env}` in `calls` und gibt ein Objekt mit verkettbarem `env()`/`quiet()`/`nothrow()` zurück, das awaitbar ist. Das Skript-Existenz-Prüfen wird umgangen, indem `HOME` auf ein Temp-Verzeichnis mit einer leeren `.agent-awake/bin/agent-awake` zeigt. Das Plugin wird nach dem Setzen von `HOME` dynamisch importiert.

```js
test('busy startet, idle stoppt, Tool beatet', async () => {
  const hooks = await AgentAwake({ $: fake$ });
  await hooks.event({ event: { type: 'session.status', properties: { sessionID: 'ses_1', status: { type: 'busy' } } } });
  await hooks['tool.execute.after']({ sessionID: 'ses_1' }, {});
  await hooks.event({ event: { type: 'session.idle', properties: { sessionID: 'ses_1' } } });
  assert.deepEqual(calls.map(c => c.cmd.split(' ').slice(-2).join(' ')), ['start opencode', 'beat opencode', 'stop opencode']);
  assert.equal(calls[0].env.AGENT_AWAKE_SESSION, 'ses_1');
  assert.equal(calls[0].env.AGENT_AWAKE_PID, String(process.pid));
});
test('ohne Skript: keine Aufrufe', async () => { /* HOME ohne Skript → calls bleibt leer */ });
test('genau ein Export', async () => {
  assert.deepEqual(Object.keys(await import(pluginPath)), ['AgentAwake']);
});
```

- [ ] **Step 2: Tests laufen lassen, sie müssen fehlschlagen.** Run: `node --test tests/opencode/`. Expected: FAIL
- [ ] **Step 3: Plugin implementieren**
- [ ] **Step 4: Tests laufen lassen, sie müssen bestehen.** Run: `node --test tests/opencode/`. Expected: PASS
- [ ] **Step 5: Commit** – `git commit -m "feat(opencode): Plugin meldet busy/idle an agent-awake"`

---

### Task 7: Config und Status (reine Logik)

**Files:**
- Create: `src/lib/config.js`, `src/lib/status.js`
- Test: `tests/lib/config.test.js`, `tests/lib/status.test.js`

**Interfaces:**
- Produces:
  - `DEFAULT_CONFIG` (Werte siehe Global Constraints)
  - `normalizeConfig(raw: unknown): Config`. Füllt Standardwerte auf, wandelt Bools mit `=== true` um und setzt `inactivityTimeoutMinutes` auf eine Ganzzahl zwischen 5 und 240 (bei NaN → 30).
  - `serializeConfig(cfg: Config): string` → `JSON.stringify(normalizeConfig(cfg), null, 2) + '\n'`
  - `AGENT_LABELS = { claude: 'Claude Code', antigravity: 'Antigravity', opencode: 'OpenCode' }`
  - `parseStatus(stdout: string): Session[]`. Ungültiges JSON oder kein Array ergibt `[]`. Einträge ohne `agent`/`sessionId` werden verworfen.
  - `formatDuration(seconds: number): string` → `< 60` ergibt `'<1 min'`, `< 3600` ergibt `'12 min'`, sonst `'1 h 05 min'`
  - `sessionLine(s: Session, nowSec: number): string` → `'Claude Code · caffeinate-app · seit 12 min'`. Für den Projektnamen zählt nur der Basisname von `cwd`. Fehlt `cwd`, entfällt dieser Teil.
  - `summarize(sessions: Session[], paused: boolean): { state: 'awake'|'idle'|'paused', headline: string, count: number }`
  - `trayMenu(sessions, paused, nowSec, actions: { togglePause: () => void, openWindow: () => void }): TrayMenuItem[]`

- [ ] **Step 1: Fehlschlagende Tests schreiben**

```js
test('normalizeConfig füllt Standardwerte und begrenzt Timeout', () => {
  assert.deepEqual(normalizeConfig(null), DEFAULT_CONFIG);
  assert.equal(normalizeConfig({ inactivityTimeoutMinutes: 1 }).inactivityTimeoutMinutes, 5);
  assert.equal(normalizeConfig({ inactivityTimeoutMinutes: '999' }).inactivityTimeoutMinutes, 240);
  assert.equal(normalizeConfig({ paused: 'yes' }).paused, false);
});
test('serializeConfig ist vom Skript lesbar (eine Ebene, "key": value)', () => {
  assert.match(serializeConfig({ paused: true }), /"paused": true/);
});
test('parseStatus verträgt Müll', () => {
  assert.deepEqual(parseStatus('kaputt'), []);
  assert.deepEqual(parseStatus('{}'), []);
});
test('formatDuration', () => {
  assert.equal(formatDuration(30), '<1 min');
  assert.equal(formatDuration(720), '12 min');
  assert.equal(formatDuration(3900), '1 h 05 min');
});
test('sessionLine', () => {
  const s = { agent: 'claude', sessionId: 'x', cwd: '/Users/mip/Documents/GitHub/caffeinate-app', startedAt: 1000 };
  assert.equal(sessionLine(s, 1720), 'Claude Code · caffeinate-app · seit 12 min');
});
test('summarize Überschriften', () => {
  assert.equal(summarize([], true).headline, 'Pausiert');
  assert.equal(summarize([], false).headline, 'Ruhig – kein Agent arbeitet');
  assert.equal(summarize([{}], false).headline, 'Wach – 1 Agent arbeitet');
  assert.equal(summarize([{}, {}], false).headline, 'Wach – 2 Agents arbeiten');
});
test('trayMenu: Sessions deaktiviert, dann Trenner, Pause, Öffnen', () => {
  const m = trayMenu([{ agent: 'opencode', sessionId: 'a', cwd: '/w/website', startedAt: 0 }], false, 180, { togglePause() {}, openWindow() {} });
  assert.deepEqual(m.map(i => i.label ?? i.type),
    ['OpenCode · website · seit 3 min', 'separator', 'Pausieren', 'Agent Awake öffnen …']);
  assert.equal(m[0].enabled, false);
  assert.equal(trayMenu([], true, 0, { togglePause() {}, openWindow() {} })[0].label, 'Fortsetzen');
});
```
Ohne Sessions beginnt das Menü direkt mit „Pausieren“ bzw. „Fortsetzen“, ohne Trenner.

- [ ] **Step 2: Tests laufen lassen, sie müssen fehlschlagen.** Run: `node --test tests/lib/`. Expected: FAIL
- [ ] **Step 3: Implementieren**
- [ ] **Step 4: Tests laufen lassen, sie müssen bestehen.** Run: `node --test tests/lib/`. Expected: PASS
- [ ] **Step 5: Commit** – `git commit -m "feat(lib): Config normalisieren, Status und Menüleisten-Menü"`

---

### Task 8: Desktop-IO (Dateien mit Sicherung, Kern installieren, Status lesen)

**Files:**
- Create: `src/app/paths.js`, `src/app/desktop-io.js`, `tests/app/fake-desktop.js`
- Test: `tests/app/desktop-io.test.js`

**Interfaces:**
- Consumes: `parseStatus`, `normalizeConfig`, `serializeConfig` (Task 7)
- Produces:
  - `paths.js`: `AA_HOME='~/.agent-awake'`, `SCRIPT='~/.agent-awake/bin/agent-awake'`, `SCRIPT_SHELL='"$HOME/.agent-awake/bin/agent-awake"'`, `VERSION_FILE='~/.agent-awake/version'`, `CONFIG_FILE='~/.agent-awake/config.json'`, `CLAUDE_DIR='~/.claude'`, `CLAUDE_SETTINGS='~/.claude/settings.json'`, `GEMINI_DIRS=['~/.gemini/antigravity','~/.gemini/antigravity-cli']`, `AG_HOOKS='~/.gemini/config/hooks.json'`, `OPENCODE_DIRS=['~/.config/opencode','~/.opencode']`, `OPENCODE_PLUGIN='~/.config/opencode/plugins/agent-awake.js'`
  - `readJsonFile(desktop, path): Promise<{ok:true, value:object|null} | {ok:false, error:string}>`. Fehlt die Datei (`ENOENT`), ergibt das `{ok:true, value:null}`. Ist sie leer oder enthält nur Leerraum: `{ok:true, value:{}}`. Ist das JSON ungültig: `{ok:false, error:'<Pfad> ist kein gültiges JSON – bitte von Hand prüfen.'}`.
  - `writeJsonFile(desktop, path, value): Promise<void>`. Legt den Elternordner an (`mkdir recursive`). Existiert die Datei und gibt es noch keine `.agent-awake.bak`, wird sie per `copyFile` gesichert. Dann wird `JSON.stringify(value, null, 2) + '\n'` geschrieben.
  - `installCore(desktop, { script: string, version: string }): Promise<void>`. Legt `bin/` und `sessions/` an, schreibt das Skript, setzt per `exec` `chmod 755 $SCRIPT_SHELL`, schreibt die Version und legt eine Config mit Standardwerten an, falls keine existiert.
  - `coreVersion(desktop): Promise<string|null>`
  - `readConfig(desktop): Promise<Config>`, `writeConfig(desktop, cfg): Promise<void>` (über `serializeConfig`, ohne Sicherung)
  - `runStatus(desktop): Promise<Session[]>` → `exec(SCRIPT_SHELL + ' status', {timeout: 5000})`
- `fake-desktop.js`: `createFakeDesktop({ files = {}, execResults = {} })`. Liefert `{ fs, childProcess: { exec }, shell: { trashItem }, calls, files }`. `fs` hält die Dateien in einer Map mit Pfaden in `~/`-Schreibweise, und Fehlermeldungen beginnen wie bei Node mit `ENOENT:`. `exec` gibt `execResults[cmd] ?? {stdout:'', stderr:'', code:0}` zurück und speichert jeden Befehl in `calls.exec`.

- [ ] **Step 1: Fehlschlagende Tests schreiben**

```js
test('fehlende Datei → value null', async () => {
  assert.deepEqual(await readJsonFile(createFakeDesktop(), CLAUDE_SETTINGS), { ok: true, value: null });
});
test('leere Datei → {}', async () => {
  const d = createFakeDesktop({ files: { [CLAUDE_SETTINGS]: '  \n' } });
  assert.deepEqual(await readJsonFile(d, CLAUDE_SETTINGS), { ok: true, value: {} });
});
test('ungültiges JSON → Fehler, Datei unverändert', async () => {
  const d = createFakeDesktop({ files: { [CLAUDE_SETTINGS]: '{ // kommentar' } });
  const r = await readJsonFile(d, CLAUDE_SETTINGS);
  assert.equal(r.ok, false); assert.match(r.error, /kein gültiges JSON/);
  assert.equal(d.files.get(CLAUDE_SETTINGS), '{ // kommentar');
});
test('writeJsonFile sichert einmal, nie zweimal', async () => {
  const d = createFakeDesktop({ files: { [CLAUDE_SETTINGS]: '{"a":1}' } });
  await writeJsonFile(d, CLAUDE_SETTINGS, { a: 2 });
  await writeJsonFile(d, CLAUDE_SETTINGS, { a: 3 });
  assert.equal(d.files.get(CLAUDE_SETTINGS + '.agent-awake.bak'), '{"a":1}');
  assert.equal(d.files.get(CLAUDE_SETTINGS), '{\n  "a": 3\n}\n');
});
test('installCore schreibt Skript, chmod, Version, Default-Config', async () => {
  const d = createFakeDesktop();
  await installCore(d, { script: '#!/bin/bash', version: '0.1.0' });
  assert.equal(d.files.get(SCRIPT), '#!/bin/bash');
  assert.ok(d.calls.exec.includes('chmod 755 "$HOME/.agent-awake/bin/agent-awake"'));
  assert.equal(await coreVersion(d), '0.1.0');
  assert.deepEqual(await readConfig(d), DEFAULT_CONFIG);
});
test('installCore überschreibt bestehende Config nicht', async () => { /* config paused:true bleibt */ });
test('runStatus parst Skript-Ausgabe', async () => {
  const d = createFakeDesktop({ execResults: { ['"$HOME/.agent-awake/bin/agent-awake" status']: { stdout: '[{"agent":"claude","sessionId":"s"}]', code: 0 } } });
  assert.equal((await runStatus(d)).length, 1);
});
```

- [ ] **Step 2: Tests laufen lassen, sie müssen fehlschlagen.** Run: `node --test tests/app/`. Expected: FAIL
- [ ] **Step 3: `paths.js`, `desktop-io.js` und `fake-desktop.js` implementieren**
- [ ] **Step 4: Tests laufen lassen, sie müssen bestehen.** Run: `node --test tests/app/`. Expected: PASS
- [ ] **Step 5: Commit** – `git commit -m "feat(app): Desktop-IO mit Sicherung, Kern-Installation, Status"`

---

### Task 9: Integrationen verwalten (erkennen, ein- und ausschalten, alles entfernen)

**Files:**
- Create: `src/app/integrations.js`
- Test: `tests/app/integrations.test.js`

**Interfaces:**
- Consumes: Task 4, 5 und 8. Den Plugin-Text bekommt die Funktion als Parameter (später aus `generated/assets.js`).
- Produces:
  - `AGENTS = ['claude', 'antigravity', 'opencode']`
  - `detectAgent(desktop, agent, { version }): Promise<{ state: 'missing'|'available'|'active'|'partial'|'error', message?: string }>`
    - `missing`: keiner der Erkennungsordner existiert (Claude: `CLAUDE_DIR`, Antigravity: `GEMINI_DIRS`, OpenCode: `OPENCODE_DIRS`).
    - Claude/Antigravity: Die Konfig wird über `readJsonFile` gelesen; `ok:false` ergibt `error` mit Meldung. Danach entscheiden `claudeHooksState` bzw. `antigravityHooksState`: absent ergibt `available`.
    - OpenCode: Fehlt die Plugin-Datei, ergibt das `available`. Enthält sie `agent-awake-version: <version>`, ergibt das `active`, sonst `partial`.
  - `enableAgent(desktop, agent, { opencodePlugin }): Promise<void>`. Liest die Konfig (bei Fehler `throw new Error(message)`), wendet `add…` an und schreibt per `writeJsonFile`. Bei OpenCode wird `opencodePlugin` nach `OPENCODE_PLUGIN` geschrieben (Ordner anlegen).
  - `disableAgent(desktop, agent): Promise<void>`. Wendet `remove…` an und schreibt nur, wenn sich etwas ändert. Bei OpenCode wird die Plugin-Datei per `shell.trashItem` entfernt.
  - `removeEverything(desktop): Promise<void>`. Schaltet alle Agents mit Zustand `active`/`partial` aus, führt `SCRIPT_SHELL + ' stop-all'` aus und verschiebt `AA_HOME` per `shell.trashItem` in den Papierkorb.

- [ ] **Step 1: Fehlschlagende Tests schreiben**

```js
test('Claude: missing ohne ~/.claude', async () => {
  assert.equal((await detectAgent(createFakeDesktop(), 'claude', { version: '0.1.0' })).state, 'missing');
});
test('Claude: enable → active, disable → available, Nutzer-Hooks bleiben', async () => {
  const user = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say fertig' }] }] } };
  const d = createFakeDesktop({ files: { [CLAUDE_SETTINGS]: JSON.stringify(user) }, dirs: [CLAUDE_DIR] });
  await enableAgent(d, 'claude', {});
  assert.equal((await detectAgent(d, 'claude', { version: '0.1.0' })).state, 'active');
  await disableAgent(d, 'claude');
  assert.deepEqual(JSON.parse(d.files.get(CLAUDE_SETTINGS)), user);
});
test('Claude: ungültige settings.json → error, enable wirft, Datei unverändert', async () => { /* … */ });
test('Antigravity: enable legt ~/.gemini/config/hooks.json an', async () => {
  const d = createFakeDesktop({ dirs: ['~/.gemini/antigravity'] });
  await enableAgent(d, 'antigravity', {});
  assert.ok(JSON.parse(d.files.get(AG_HOOKS))['agent-awake']);
});
test('OpenCode: Plugin mit anderer Version → partial', async () => {
  const d = createFakeDesktop({ dirs: ['~/.opencode'], files: { [OPENCODE_PLUGIN]: '// agent-awake-version: 0.0.9' } });
  assert.equal((await detectAgent(d, 'opencode', { version: '0.1.0' })).state, 'partial');
});
test('removeEverything: Hooks raus, stop-all, Ordner in den Papierkorb', async () => {
  /* nach enable claude: removeEverything → settings ohne eigene Hooks, calls.exec enthält stop-all, calls.trash enthält '~/.agent-awake' */
});
```
Dazu den Fake um `dirs`-Vorgabe und `calls.trash` erweitern; `fs.exists` gilt auch für Ordner.

- [ ] **Step 2: Tests laufen lassen, sie müssen fehlschlagen.** Run: `node --test tests/app/integrations.test.js`. Expected: FAIL
- [ ] **Step 3: Implementieren**
- [ ] **Step 4: Tests laufen lassen, sie müssen bestehen.** Run: `node --test tests/app/`. Expected: PASS
- [ ] **Step 5: Commit** – `git commit -m "feat(app): Agents erkennen, ein-/ausschalten, alles entfernen"`

---

### Task 10: Build zu einer einzelnen HTML-Datei

**Files:**
- Create: `scripts/build.mjs`, `src/app/index.html`, `src/app/styles.css`, `src/app/main.js` (vorerst nur Platzhalter: `document.body.dataset.ready = '1'`)
- Test: `tests/build.test.js`

**Interfaces:**
- Produces:
  - `src/app/generated/assets.js` mit `export const ASSET_VERSION`, `HOOK_SCRIPT`, `OPENCODE_PLUGIN`. `__VERSION__` ist darin durch die Version aus `package.json` ersetzt.
  - `dist/index.html`: eine Datei mit `<title>Agent Awake</title>`, dem Manifest-Tag `<script type="application/json" id="claude-artifacts-manifest">{"permissions": ["full-access", "menu-bar", "notifications"]}</script>`, dem eingebetteten CSS in `<style>` und genau einem `<script type="module">` mit dem esbuild-Bundle (`format: 'esm'`, `bundle: true`, `minify: false`).
- `index.html`-Vorlage enthält die Platzhalter `/*APP_STYLE*/` und `/*APP_SCRIPT*/` sowie `<main id="app"></main>`.

- [ ] **Step 1: Fehlschlagenden Test schreiben**

```js
test('build erzeugt eine selbstständige HTML-Datei', () => {
  execFileSync('node', ['scripts/build.mjs']);
  const html = readFileSync('dist/index.html', 'utf8');
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.match(html, /<title>Agent Awake<\/title>/);
  assert.match(html, /id="claude-artifacts-manifest">\{"permissions": \["full-access", "menu-bar", "notifications"\]\}/);
  assert.equal((html.match(/<\/script>/g) || []).length, 2);
  assert.doesNotMatch(html, /<script[^>]+src=/);
  assert.doesNotMatch(html, /__VERSION__/);
  assert.ok(html.includes(`AGENT_AWAKE_VERSION=\\"${version}\\"`));
});
```

- [ ] **Step 2: Test laufen lassen, er muss fehlschlagen.** Run: `node --test tests/build.test.js`. Expected: FAIL
- [ ] **Step 3: `build.mjs` implementieren**

Ablauf: Version lesen, Skript und Plugin lesen, `__VERSION__` ersetzen, `assets.js` mit `JSON.stringify(...)` schreiben (dabei jedes `</` als `<\/` maskieren), `esbuild.build({ entryPoints: ['src/app/main.js'], bundle: true, format: 'esm', write: false })`, Platzhalter ersetzen und `dist/index.html` schreiben.

- [ ] **Step 4: Test laufen lassen, er muss bestehen.** Run: `node --test tests/build.test.js`. Expected: PASS
- [ ] **Step 5: Commit** – `git commit -m "build: dist/index.html als einzelne Artefakt-Datei"`

---

### Task 11: App-Oberfläche, Einrichten, Menüleiste, Abfrage-Schleife

**Files:**
- Create: `src/app/icons.js`, `src/app/view.js`
- Modify: `src/app/main.js`, `src/app/styles.css`
- Test: `tests/app/view.test.js` (View-Model-Funktion, ohne DOM)

**Interfaces:**
- Consumes: alles aus den Tasks 7 bis 10
- Produces:
  - `icons.js`: `drawAppIcon(): string` (256×256-PNG-Data-URL: Kaffeetasse auf farbiger Kachel, kleiner als 256 KB) und `drawTrayIcon(state: 'awake'|'idle'|'paused'): string` (36×36, schwarz auf transparent; gefüllt, leer bzw. durchgestrichen)
  - `view.js`:
    - `buildViewModel({ sessions, paused, config, agents, nowSec, error }): ViewModel` (rein, testbar)
    - `render(root: HTMLElement, vm: ViewModel, handlers): void` (DOM, nur `textContent`)
  - Agent-Zustand als Text: `missing` → `'nicht gefunden'`, `available` → `'verfügbar'`, `active` → `'aktiv'`, `partial` → `'weicht ab'` (mit Knopf `'Reparieren'`), `error` → `message`

Feste Texte:
- Knöpfe: `'Einrichten'`, `'Als App installieren'`, `'Pausieren'`/`'Fortsetzen'`, `'Alles entfernen …'`, `'Ja, alles entfernen'`, `'Abbrechen'`
- Abschnitte: `'Agents'`, `'Einstellungen'`
- Einstellungen: `'Bildschirm anlassen'`, `'Nur am Netzteil'`, `'Ohne Lebenszeichen aufgeben nach'` + `'min'`, `'Mitteilungen'`
- Hinweis außerhalb der App: `'Diese Seite funktioniert nur als installierte App. Öffne sie in der Claude-Desktop-App und wähle „Als App installieren“.'`
- Bestätigung beim Entfernen: `'Entfernt die Hooks aus Claude Code und Antigravity, das OpenCode-Plugin, beendet laufende Sessions und verschiebt ~/.agent-awake in den Papierkorb.'`
- Mitteilungen: `'Mac wird wach gehalten – ' + headline` bzw. `'Kein Agent arbeitet mehr – der Mac schläft wieder normal.'`

- [ ] **Step 1: Fehlschlagende Tests für `buildViewModel` schreiben**

```js
test('ViewModel: Überschrift, Sessions, Agent-Texte', () => {
  const vm = buildViewModel({
    sessions: [{ agent: 'claude', sessionId: 's', cwd: '/x/caffeinate-app', startedAt: 0 }],
    paused: false, config: DEFAULT_CONFIG, nowSec: 720, error: null,
    agents: { claude: { state: 'active' }, antigravity: { state: 'available' }, opencode: { state: 'partial' } },
  });
  assert.equal(vm.headline, 'Wach – 1 Agent arbeitet');
  assert.deepEqual(vm.sessionLines, ['Claude Code · caffeinate-app · seit 12 min']);
  assert.deepEqual(vm.agents.map(a => [a.label, a.stateText, a.enabled, a.canRepair]), [
    ['Claude Code', 'aktiv', true, false], ['Antigravity', 'verfügbar', false, false], ['OpenCode', 'weicht ab', true, true]]);
  assert.equal(vm.pauseLabel, 'Pausieren');
});
test('ViewModel: Agent mit Fehler zeigt Meldung, Schalter gesperrt', () => { /* state error → stateText = message, toggleDisabled true */ });
```

- [ ] **Step 2: Tests laufen lassen, sie müssen fehlschlagen.** Run: `node --test tests/app/view.test.js`. Expected: FAIL
- [ ] **Step 3: `view.js` und `icons.js` implementieren**
- [ ] **Step 4: Tests laufen lassen, sie müssen bestehen.** Run: `node --test tests/app/`. Expected: PASS
- [ ] **Step 5: `main.js` implementieren** (Ablauf festgelegt, Details beim Umsetzer)

1. `const desktop = await globalThis.claude?.use?.('desktop')`. Fehlt `desktop?.fs`: Ist `await desktop?.install.state()` gleich `'available'`, wird der Knopf „Als App installieren“ gezeigt (`desktop.install.request()` beim Klick). Sonst erscheint der Hinweistext. Danach Ende.
2. `desktop.app.dock.setIcon(drawAppIcon())`. Danach `desktop.window.setOptions({ titleBarStyle: 'hiddenInset', dragHeight: 36, vibrancy: 'under-window', width: 460, height: 640 })`, bei jedem Laden mit genau diesen Werten. Fehler werden abgefangen.
3. Steht `permissions.state('full-access')` nicht auf `'granted'` oder ist `coreVersion() !== ASSET_VERSION`, wird die Ansicht mit dem Knopf „Einrichten“ gezeigt. Ein Klick führt aus: `permissions.request(['full-access','menu-bar','notifications'])`, danach `installCore({ script: HOOK_SCRIPT, version: ASSET_VERSION })`. Ist dabei ein OpenCode-Plugin `partial`, wird es neu geschrieben. Danach folgt Schritt 4.
4. Abfrage-Schleife alle 3000 ms: `runStatus`, `readConfig`, beim ersten Durchlauf und nach jeder Aktion `detectAgent` für alle drei Agents. Dann `buildViewModel` und `render`. Ist `menu-bar` gewährt: `tray.set({ icon: drawTrayIcon(state), title: count ? String(count) : '', toolTip: headline, menu: trayMenu(...) })`. Zusätzlich `dock.setBadge(count ? String(count) : '')`. Wechselt der Zustand zwischen `idle` und `awake`, `config.notifications` ist an und `notifications` gewährt, wird `notification.show({ body })` aufgerufen.
5. Aktionen:
   - Schalter pro Agent → `enableAgent`/`disableAgent`
   - „Reparieren“ → `enableAgent`
   - Pause, Einstellungen → `writeConfig(normalizeConfig({...config, …}))`
   - Entfernen → Bestätigung zeigen, dann `removeEverything` und `tray.remove()`
   - Fehler landen als Text in einer Meldungsleiste (`error` im ViewModel).
6. Der Menüpunkt „Agent Awake öffnen …“ ruft `desktop.window.show()` auf.

- [ ] **Step 6: Build und alle Tests**

Run: `npm run build && npm test`
Expected: Build ohne Fehler, alle JS- und bats-Tests PASS

- [ ] **Step 7: Commit** – `git commit -m "feat(app): Oberfläche, Einrichten, Menüleiste und Status-Schleife"`

---

### Task 12: Veröffentlichen und auf dem Mac prüfen

**Files:**
- Modify: `docs/superpowers/specs/2026-11-28-agent-awake-design.md` (Abschnitt 8: Befunde eintragen)
- Create: `README.md` (Installation, Funktionsweise, „Alles entfernen“, bekannte Einschränkungen)

- [ ] **Step 1: Veröffentlichen**

Vor dem ersten Veröffentlichen den `guide`-Topic `pages` der Artefakt-Tools lesen. Dann `publish_files` mit `dist/index.html` als `index.html`, Titel `Agent Awake`, Icon `coffee`. Danach `declare_capabilities` mit `{desktop: {}}`. Den Slug in `README.md` notieren, damit spätere Versionen dasselbe Artefakt neu veröffentlichen.

- [ ] **Step 2: Installieren und einrichten** (durch den Nutzer)

In der Claude-Desktop-App das Artefakt öffnen, „Als App installieren“ wählen, dann „Einrichten“, Rechte erlauben und die drei Agents einschalten.
Expected: Alle drei Agents zeigen „aktiv“. `~/.claude/settings.json.agent-awake.bak` existiert, falls es vorher eine `settings.json` gab.

- [ ] **Step 3: Claude Code im Terminal**

Einen Prompt mit längerer Arbeit abschicken und währenddessen `pmset -g assertions | grep -i caffeinate` ausführen.
Expected: Ein Eintrag `PreventUserIdleSystemSleep` von `caffeinate`, die App zeigt „Wach – 1 Agent arbeitet“. Nach der Antwort: Der Eintrag verschwindet innerhalb von 30 s, die App zeigt „Ruhig – kein Agent arbeitet“.

- [ ] **Step 4: Abbruch mit Esc und Agent beenden**

Einen Prompt abschicken und mit Esc abbrechen. Expected: Der Eintrag bleibt bestehen und verschwindet nach dem Timeout. Zum schnelleren Testen den Timeout vorübergehend auf 5 min stellen.
Claude Code während der Arbeit beenden. Expected: Der Eintrag verschwindet innerhalb von 30 s.

- [ ] **Step 5: Code-Tab der Claude-Desktop-App, Antigravity (App und CLI), OpenCode**

Für jeden Agent dasselbe wie in Step 3. Bei Antigravity prüfen, ob die Hooks erst unter Customizations → Hooks freigeschaltet werden müssen und ob der Matcher `.*` bei `PostToolUse` greift. Falls ein Agent nicht wach hält: das Problem eingrenzen (`~/.agent-awake/log`, Marker), im Code beheben (mit Test) und neu veröffentlichen. Lässt sich das Problem nicht beheben, kommt es als bekannte Einschränkung in die README und den Spec.

- [ ] **Step 6: Pause und Entfernen**

Pause während der Arbeit. Expected: Der Eintrag verschwindet innerhalb von 30 s. „Alles entfernen …“ → „Ja, alles entfernen“. Expected: Die Hooks sind aus beiden JSON-Dateien entfernt (eigene Einträge des Nutzers bleiben), das Plugin liegt im Papierkorb, ebenso `~/.agent-awake`. Ein neuer Claude-Prompt läuft ohne Fehlermeldung.

- [ ] **Step 7: Befunde dokumentieren und committen**

```bash
git add README.md docs/superpowers/specs/2026-11-28-agent-awake-design.md
git commit -m "docs: README und Prüfbefunde auf dem Gerät"
```
