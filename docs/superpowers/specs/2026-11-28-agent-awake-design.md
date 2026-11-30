# Agent Awake – Design

**Datum:** 2026-11-28
**Status:** Entwurf zur Freigabe
**Repo:** `~/Documents/GitHub/caffeinate-app`

> Markierung: **(entschieden)** = vom Auftraggeber so festgelegt.
> **(Vorschlag)** = Entscheidung beim Design, korrigierbar.

---

## 1. Absicht und Warum

Lokale KI-Coding-Agents laufen oft lange. Geht der Mac währenddessen in den Ruhezustand, bricht der Lauf ab oder bleibt hängen. `caffeinate` verhindert das. Es manuell im Terminal zu starten und wieder zu beenden, ist aber umständlich und wird leicht vergessen.

**Agent Awake** hält den Mac automatisch wach, **genau solange ein Agent arbeitet**, und lässt ihn sonst normal schlafen. Bedient wird es über eine kleine Mac-App, die als Claude-Artefakt installiert wird. Sie bietet eine Menüleisten-Anzeige und Einstellungen.

## 2. Ziele

1. Der Mac bleibt wach, solange mindestens ein unterstützter Agent **arbeitet**: vom Abschicken eines Prompts bis die Antwort fertig ist. Eine offene, untätige Session zählt nicht. **(entschieden: Variante B „nur solange er arbeitet“)**
2. Wartet ein Agent auf eine Freigabe („Darf ich …?“), bleibt der Mac ebenfalls wach, begrenzt durch den Inaktivitäts-Timeout aus Ziel 6. **(Vorschlag, unwidersprochen)**
3. Unterstützte Agents in v1 **(entschieden)**:
   - **Claude Code**: Terminal, IDE-Erweiterungen und Code-Tab der Claude-Desktop-App, sofern dort `~/.claude/settings.json` gilt
   - **Antigravity**: App/IDE und CLI
   - **OpenCode**
4. Das Wachhalten funktioniert **auch, wenn die App geschlossen ist**. **(entschieden: Bauweise B)**
5. Die App zeigt den Status, schaltet jeden Agent einzeln ein und aus (Integration installieren bzw. entfernen), bietet Pause und Einstellungen. **(entschieden: „UI mit Einstellungsmöglichkeiten“, „Artefakt als macOS-App“)**
6. Es bleibt kein dauerhaftes Wachhalten zurück. `caffeinate` endet spätestens, wenn
   - der Agent „fertig“ meldet,
   - der Agent-Prozess endet (Absturz, Fenster zu) oder
   - der Agent eine Zeit lang keine Aktivität mehr meldet (Inaktivitäts-Timeout, Standard 30 Minuten). **(Vorschlag)**

## 3. Nicht-Ziele

- **Kein manuelles Wachhalten, keine Timer.** Der aktuelle Anwendungsfall ist nur „Agent läuft“. **(entschieden)**
- **Wach bei zugeklapptem Deckel.** `caffeinate` verhindert nur den Leerlauf-Schlaf, nicht den Schlaf beim Zuklappen. `sudo pmset disablesleep` ist bewusst nicht Teil der App.
- Weitere Agents in v1 (Codex, Gemini CLI, Copilot CLI). Die Architektur muss sie aber später ohne Umbau erlauben.
- Cloud- oder Remote-Sessions, die nicht auf diesem Mac laufen.
- Windows und Linux.

## 4. Anti-Ziele (gescheitert, auch wenn es „funktioniert“)

- Der Mac bleibt die ganze Nacht wach, weil ein „fertig“-Signal verloren ging, etwa nach einem Abbruch mit Esc in einer offenen Session.
- Die App überschreibt oder beschädigt bestehende Hooks, Plugins oder Einstellungen der Agents.
- Hooks bremsen den Agent spürbar, lassen ihn hängen oder schreiben Text in seine Ausgabe.
- Ein Agent wirft Fehler, weil Agent Awake gelöscht wurde, die Hooks aber noch eingetragen sind.

## 5. Rahmenbedingungen

### 5.1 Plattform: Claude-Artefakt als Mac-App (entschieden)

- Die App ist **eine einzelne, selbstständige HTML-Seite**. Sie wird als Artefakt veröffentlicht und in der Claude-Desktop-App per „Als App installieren“ installiert.
- Sie nutzt die `desktop`-Capability (`capabilities: {desktop: {}}`). Rechte im Manifest-Tag `claude-artifacts-manifest`: `"full-access"` (Dateien, Prozesse), `"menu-bar"`, `"notifications"`.
- Die erste Anfrage nach einem Recht muss **aus einem Klick** heraus kommen. Beim Laden der Seite darf nicht ungefragt gefragt werden.
- Prozesse und das Menüleisten-Symbol der App **enden, wenn ihr Fenster geschlossen oder die Seite neu geladen wird**. Deshalb darf nichts, was weiterlaufen muss, von der App abhängen. Daraus folgt Bauweise B.
- `"full-access"` gibt es nur bei einem Artefakt der eigenen Organisation, in das niemand von außen geschrieben hat. Die App ist nur für den eigenen Gebrauch gedacht.
- App-Name = `<title>`. Ein eigenes Icon wird per Canvas gezeichnet (`desktop.app.dock.setIcon`). Das Menüleisten-Icon ist ein schwarz-transparentes Template-PNG.

### 5.2 Gerät

- MacBook mit Apple Silicon, aktuelles macOS.
- Hook-Skript nur mit macOS-Bordmitteln (bash/zsh, `ps`, `caffeinate`, `kill`, `plutil`, `pmset`). **Keine zusätzlichen Abhängigkeiten** wie `jq` oder Node für das Skript.

### 5.3 Schnittstellen der Agents (Stand 2026-11)

| Agent | Wo | „Arbeit beginnt“ | „Aktivität“ (Heartbeat) | „Fertig“ | Session-ID |
|---|---|---|---|---|---|
| Claude Code | `~/.claude/settings.json` → `hooks` | `UserPromptSubmit` | `PreToolUse`/`PostToolUse`, `Notification` | `Stop`, `StopFailure`, `SessionEnd` | stdin `session_id` |
| Antigravity | `~/.gemini/config/hooks.json`, gilt für App, CLI und IDE; Top-Level-Schlüssel = Hook-Name | `PreInvocation` (vor **jedem** Modellaufruf, daher idempotent behandeln) | `PreToolUse`/`PostToolUse`, `PostInvocation` | `Stop` (Feld `fullyIdle`) | stdin `conversationId` |
| OpenCode (2.x) | Plugin-Datei in `~/.config/opencode/plugins/` | `session.execution.started` | `session.step.started`, `session.tool.called`/`success`/`failed` | `session.execution.succeeded`/`failed`/`interrupted` (außer Grund `superseded`), `session.deleted` | `data.sessionID` im Event |

Wichtige Eigenheiten:
- Bei Claude Code wird Text auf stdout von `UserPromptSubmit` dem Prompt als Kontext hinzugefügt. Antigravity erwartet auf stdout nur JSON. **Das Skript schreibt deshalb nie etwas auf stdout.**
- Bei einem Abbruch durch den Nutzer (Esc) kommt bei Claude Code kein `Stop`. Den Fall deckt der Inaktivitäts-Timeout ab.
- Antigravity liefert keine PID. Der Agent-Prozess wird über den Prozessbaum ermittelt (siehe 7.1).

## 6. Bauweisen (Approaches)

**A: Die App hält wach.** Hooks hinterlegen nur „arbeite/fertig“-Notizen. Die App liest sie und steuert ein einziges `caffeinate`.
+ Alles an einem Ort, Einstellungen wirken sofort.
− Wirkt nur, solange die App läuft. Nach einem Neustart oder einem App-Update kann der Mac mitten im Lauf einschlafen.

**B: Die Hooks halten wach, die App ist die Schaltzentrale.** ← **gewählt**
Der Hook startet beim Arbeitsbeginn selbst ein an den Agent gekoppeltes `caffeinate` und beendet es bei „fertig“. Die App zeigt den Status, stellt ein, installiert die Integrationen und pausiert.
+ Unabhängig davon, ob die App läuft. Absturz-Schutz über die Prozess-Kopplung.
− Logik ist auf Skript und App verteilt. Manche Einstellungen gelten erst ab dem nächsten Arbeitsbeginn.

**C: Ohne Hooks, Arbeit an der Prozessorlast erkennen.** ← verworfen
Während das Modell auf dem Server rechnet, ist der Agent lokal fast untätig. Der Mac würde genau dann einschlafen.

**Begründung für B:** Kern des Werkzeugs ist, dass der Mac nicht mitten im Lauf einschläft. Der wahrscheinlichste Fehler wäre eine nicht laufende App, und B schließt genau diesen Fehler aus.

## 7. Design

### 7.1 Hook-Skript `agent-awake` (Vorschlag für die Details)

Installiert nach `~/.agent-awake/bin/agent-awake` (ausführbar). Die Agents rufen es auf mit:

```
agent-awake start <agent>      # Arbeit beginnt (idempotent)
agent-awake beat  <agent>      # Lebenszeichen
agent-awake stop  <agent>      # fertig
agent-awake status             # JSON-Liste aktiver Sessions für die App
```

Die Hook-JSON kommt über stdin. Das Skript liest daraus die Session-ID (`session_id` bzw. `conversationId`; bei OpenCode als Argument oder Umgebungsvariable).

**Ablauf `start`:**
1. Konfiguration lesen. Bei `paused` sofort mit Exit 0 enden.
2. Agent-PID bestimmen: `AGENT_AWAKE_PID` (OpenCode setzt sie selbst). Sonst vom eigenen Elternprozess aufwärts laufen, bis ein Prozess zum Agent passt (Namensmuster je Agent). Notfalls den direkten Elternprozess nehmen.
3. Gibt es für diese Session schon einen Marker und läuft dessen Wächter noch, nur den Marker auffrischen (`touch`) und enden. Das macht `start` idempotent, was für `PreInvocation` von Antigravity wichtig ist.
4. Sonst einen **Wächter** losgelöst starten (`nohup`, stdin/stdout/stderr nach `/dev/null`, vom Hook entkoppelt). Danach `caffeinate <flags> -w <Wächter-PID>` ebenso losgelöst.
5. Marker schreiben: `~/.agent-awake/sessions/<agent>-<sessionId>.json` mit `agent`, `sessionId`, `agentPid`, `watchdogPid`, `caffeinatePid`, `startedAt`, `cwd`.

**Wächter** (kleine Shell-Schleife, prüft etwa alle 30 Sekunden). Er endet, sobald eines davon zutrifft:
- Der Marker ist weg (`stop` wurde aufgerufen).
- Der Agent-Prozess lebt nicht mehr.
- Der Marker ist älter als der Inaktivitäts-Timeout (letzter `start`/`beat` zu lange her).
- Pause ist aktiv.
- „Nur am Netzteil“ ist eingeschaltet und der Mac läuft auf Akku (`pmset -g batt`).

Endet der Wächter, endet über `-w` automatisch auch `caffeinate`. Der Wächter räumt dabei seinen Marker auf.

**`beat`:** frischt den Marker auf (`touch`). Fehlt der Marker, startet `beat` die Session wie `start` (Agent arbeitet schon, `start` kam nie an oder die Session endete durch Pause, Akku oder Timeout). Ausnahme: Claude-`Notification` startet nichts, weil sie auch nach `Stop` kommt.
**`stop`:** entfernt den Marker und beendet den Wächter sofort. Vorher wird geprüft, dass die PID wirklich zum eigenen Wächter gehört, als Schutz gegen wiederverwendete PIDs.
**`status`:** entfernt tote Marker und gibt die aktiven Sessions als JSON aus. Das ist die einzige Ausgabe auf stdout, und `status` wird nur von der App aufgerufen.

**Pflichten für jeden Aufruf aus einem Hook:** Rückkehr in deutlich unter 200 ms, immer Exit 0, nichts auf stdout, Fehler höchstens in `~/.agent-awake/log` (Größe begrenzt).

**Warum ein Wächter statt `caffeinate -w <Agent-PID>` direkt:** Nur so lassen sich Inaktivitäts-Timeout, Pause und „nur am Netzteil“ auch für schon laufende Sessions durchsetzen, ohne dass die App läuft.

### 7.2 Integrationen (installiert und entfernt von der App)

Jeder Hook-Befehl ist abgesichert, damit ein gelöschtes Skript nie einen Agent stört:

```sh
[ -x "$HOME/.agent-awake/bin/agent-awake" ] && "$HOME/.agent-awake/bin/agent-awake" start claude || true
```

- **Claude Code:** Einträge in `~/.claude/settings.json` → `hooks` werden **zusammengeführt**, nicht ersetzt:
  - `UserPromptSubmit` → `start`
  - `PostToolUse` (Matcher `*`) und `Notification` → `beat`
  - `Stop`, `StopFailure`, `SessionEnd` → `stop`

  Eigene Einträge sind am Befehlspfad `/.agent-awake/bin/agent-awake` erkennbar. Beim Entfernen verschwinden nur diese. Vor der ersten Änderung wird eine Sicherung `settings.json.agent-awake.bak` angelegt.
- **Antigravity:** In `~/.gemini/config/hooks.json` kommt ein eigener Top-Level-Schlüssel `"agent-awake"` mit `PreInvocation` → `start`, `PostToolUse` → `beat` und `Stop` → `stop` (nur wenn `fullyIdle` wahr ist; die Prüfung übernimmt das Skript). Entfernen heißt: diesen Schlüssel löschen. Andere Schlüssel bleiben unberührt. Datei und Ordner werden angelegt, falls sie fehlen. Sicherung wie oben.
- **OpenCode:** Die Datei `~/.config/opencode/plugins/agent-awake.js` wird geschrieben bzw. gelöscht (`XDG_CONFIG_HOME` wird beachtet; `OPENCODE_CONFIG` wird in v1 nicht ausgewertet). Das Plugin (Standard-Export mit `id` und `setup`) abonniert die Events, ruft das Skript über `node:child_process` auf und übergibt `sessionID` sowie `AGENT_AWAKE_PID = process.pid`.

Die App erkennt pro Agent drei Zustände: **nicht gefunden** (kein Konfig-Ordner), **verfügbar** (gefunden, Integration aus) und **aktiv** (Integration eingetragen). Hat jemand die Konfiguration von Hand verändert, zeigt die App das an und repariert sie auf Klick.

### 7.3 Konfiguration

`~/.agent-awake/config.json`. Das Skript liest sie bei jedem `start` und der Wächter bei jeder Prüfung.

| Schlüssel | Standard | Wirkung |
|---|---|---|
| `paused` | `false` | Kein neues Wachhalten. Laufende Wächter enden bei der nächsten Prüfung. |
| `keepDisplayOn` | `false` | `caffeinate -di` statt `-i`, gilt ab dem nächsten `start` |
| `inactivityTimeoutMinutes` | `30` | siehe Wächter |
| `onlyOnAC` | `false` | Auf Akku nicht wach halten |
| `notifications` | `false` | Die App meldet „Mac wird wach gehalten“ bzw. „schläft wieder normal“, nur solange sie läuft |

**Warum 30 Minuten (Vorschlag):** Ein einzelner Bash-Aufruf von Claude Code ist standardmäßig auf wenige Minuten begrenzt, und Modellaufrufe dauern selten länger. 30 Minuten ohne jedes Lebenszeichen bedeuten praktisch, dass der Agent nicht mehr arbeitet. Das ist der Fall „Esc gedrückt und weggegangen“.

### 7.4 Die App (Vorschlag für Aufbau und Aussehen)

**Name:** „Agent Awake“. **Sprache der Oberfläche:** Deutsch.

**Erster Start:** Eine Willkommensansicht mit der Schaltfläche **„Einrichten“**. Ein Klick fragt die Rechte an (`full-access`, `menu-bar`, `notifications`), schreibt Skript und Konfiguration und zeigt dann die gefundenen Agents mit Schaltern. Wird die Seite außerhalb der installierten App geöffnet, erscheint eine Schaltfläche „Als App installieren“ bzw. ein Hinweis.

**Menüleiste:**
```
 ☕︎ 2                 ← Symbol gefüllt = wach, leer = ruhig, durchgestrichen = Pause
 ├ Claude Code · caffeinate-app · seit 12 min
 ├ OpenCode · website · seit 3 min
 ├ ─────────────
 ├ Pausieren
 └ Agent Awake öffnen …
```

**Fenster:**
```
┌ Agent Awake ─────────────────────────────────────┐
│  ● Wach – 2 Agents arbeiten                      │
│    Claude Code   caffeinate-app      12 min      │
│    OpenCode      website              3 min      │
│                                     [ Pausieren ] │
├──────────────────────────────────────────────────┤
│  Agents                                          │
│    Claude Code      aktiv        [■ an ]         │
│    Antigravity      verfügbar    [□ aus]         │
│    OpenCode         aktiv        [■ an ]         │
├──────────────────────────────────────────────────┤
│  Einstellungen                                   │
│    Bildschirm anlassen               [□]         │
│    Nur am Netzteil                   [□]         │
│    Ohne Lebenszeichen aufgeben nach  [30] min    │
│    Mitteilungen                      [□]         │
│                         [ Alles entfernen … ]    │
└──────────────────────────────────────────────────┘
```

- Die App fragt `agent-awake status` etwa alle 3 Sekunden ab und aktualisiert Fenster, Menüleiste und Dock-Badge.
- Wird das Fenster geschlossen, läuft die App in der Menüleiste weiter. Das Wachhalten hängt davon nicht ab.
- **„Alles entfernen …“** nimmt alle Integrationen heraus, beendet laufende Wächter und verschiebt `~/.agent-awake` in den Papierkorb. Die Aktion zeigt vorher, was sie tun wird, und braucht einen zweiten Klick.
- **Updates:** Die App trägt Skript und Plugin in sich, jeweils mit Versionsnummer. Weicht die installierte Version ab, schreibt sie die Dateien beim Start neu.

### 7.5 Repo-Aufbau (Vorschlag)

```
caffeinate-app/
  src/app/            # HTML, CSS, JS der App (Quellen)
  src/lib/            # reine Logik: Hooks zusammenführen/entfernen, Status parsen
  hooks/agent-awake   # Hook-Skript (bash)
  integrations/opencode/agent-awake.js
  scripts/build.mjs   # baut dist/index.html: bettet Skript, Plugin und lib ein
  tests/              # Skript-Tests (bash) + Logik-Tests (node:test)
  dist/index.html     # das veröffentlichte Artefakt
  docs/superpowers/specs/
```

Die Artefakt-Seite muss eine einzige Datei sein. Deshalb gibt es einen kleinen Build-Schritt, der Skript und Plugin als Text einbettet. Die Logik, die fremde Konfigurationsdateien verändert, liegt als reine Funktionen in `src/lib/` und ist **vollständig getestet**.

### 7.6 Auslieferung

1. `dist/index.html` bauen.
2. Claude veröffentlicht die Datei als Artefakt und deklariert danach `capabilities: {desktop: {}}`.
3. Du öffnest das Artefakt in der Claude-Desktop-App, wählst „Als App installieren“ und klickst in der App auf „Einrichten“.
4. Bei späteren Versionen veröffentlicht Claude dasselbe Artefakt neu. Die App fragt die Rechte für die neue Version erneut an und aktualisiert Skript und Plugin.

## 8. Dem Umsetzer überlassen

- Genaue Namensmuster der Agent-Prozesse beim Lauf durch den Prozessbaum (Claude-Code-Binary, Antigravity-App/CLI, OpenCode) – auf dem Gerät nachprüfen
- Ob der Code-Tab der Claude-Desktop-App die Hooks aus `~/.claude/settings.json` ausführt. Falls nicht: als bekannte Einschränkung dokumentieren.
- Ob Antigravity neue Hooks erst freigeschaltet haben will (Customizations → Hooks) und wie sich `Stop`/`fullyIdle` in App, CLI und IDE tatsächlich verhalten
- JSON lesen im Skript ohne `jq` (z. B. `plutil -extract … raw`)
- Icon-Gestaltung, Abfrageintervalle, Layout-Details
- Testwerkzeug für das Bash-Skript
- Schutz gegen gleichzeitige `start`/`stop`-Aufrufe derselben Session (z. B. Sperre per `mkdir`)

## 9. Risiken

- **API-Änderungen der Agents:** Hook-Namen und -Formate ändern sich häufig. Die Integrationen sind deshalb gekapselt und versioniert, und die App zeigt „Konfiguration weicht ab“ an.
- **Fremde Konfigurationsdateien:** Sicherung vor der ersten Änderung, nur eigene Einträge anfassen, Tests für Zusammenführen und Entfernen.
- **Hintergrund-Aufgaben:** Startet ein Agent einen Befehl im Hintergrund und beendet dann seinen Durchlauf (`Stop`), wird der Mac nicht mehr wach gehalten, obwohl der Befehl noch läuft. Das ist eine bekannte Einschränkung von v1.
- **Desktop-API des Artefakts** ist neu. Fällt `full-access` aus, muss die App das klar sagen, statt still nichts zu tun.

### Befunde aus der Umsetzung (Stand 2026-11-28)

- **Agent-PID:** Keine Namensmuster. Das Skript nimmt den ersten Vorfahren, der keine Shell ist. Auf dem Gerät laufende Prozesse heißen u. a. `claude` (Terminal, VS-Code-Erweiterung, Claude-Desktop-App), `agy` und `opencode-cli`.
- **Gerätetest:** Von Hand aus einer Claude-Code-Session aufgerufen (nicht als Hook, mit eigenem Zustandsordner) koppelte sich das Skript an den Prozess `claude`. `pmset -g assertions` zeigte `PreventUserIdleSystemSleep` von `caffeinate`, nach `stop` nicht mehr.
- **Ordner:** `~/.gemini/antigravity`, `~/.gemini/antigravity-cli`, `~/.config/opencode` und `~/.opencode` sind auf dem Gerät vorhanden.
- **JSON ohne `jq`:** Bash-Regex (`=~`), erster Treffer.
- **Testwerkzeug:** `bats`.
- **Gleichzeitige Aufrufe:** Sperre per `mkdir`. Sperren, die älter als 10 s sind, gelten als verwaist.
- **Claude-Code-Hooks:** Auf dem Gerät erfassen sie eine echte Session, und `caffeinate` läuft nach dem Ende des Hook-Aufrufs weiter.
- **OpenCode:** Version 2.4.2 lehnt Plugins im Format von OpenCode 1.x ab. Das Plugin wurde auf die 2.x-Schnittstelle umgestellt (Event-Formate aus `/openapi.json`). Damit funktioniert OpenCode auf dem Gerät (vom Nutzer bestätigt).
- **Offen:** Code-Tab der Claude-Desktop-App, Hooks in Antigravity sowie die übrigen Funktionen der installierten App (siehe README).
