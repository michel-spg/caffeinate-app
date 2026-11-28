# Agent Awake

Hält den Mac per `caffeinate` wach, solange Claude Code, Antigravity oder OpenCode arbeiten. Eingerichtet und bedient wird das über eine Mac-App, die als Claude-Artefakt installiert wird.

Die veröffentlichte App ist noch Version 0.1.0 und enthält das alte OpenCode-Plugin. Version 0.1.1 muss noch veröffentlicht werden.

Zur Bedienung der App siehe die [Anleitung](docs/ANLEITUNG.md).

## Entwickeln

```sh
npm install
npm test        # JS-Tests (node:test) und Skript-Tests (bats)
npm run build   # erzeugt dist/index.html
```

Vor jedem neuen Release die `version` in `package.json` erhöhen. Nur bei geänderter Version schreibt die App Skript und OpenCode-Plugin neu.

## Installation

1. `npm run build`
2. `dist/index.html` mit `capabilities: {desktop: {}}` in dasselbe Artefakt veröffentlichen: <https://claude.ai/artifact/7VQnJs5PndSi5fUvrDsrbx> (privat). Aus einer neuen Claude-Session diese Adresse als Ziel angeben, sonst entsteht ein zweites Artefakt.
3. Das Artefakt in der Claude-Desktop-App öffnen und „Als App installieren“ wählen.
4. In der App auf „Einrichten“ klicken, die Rechte erlauben und die Agents einschalten.

## Funktionsweise

Die Agent-Hooks (bei OpenCode ein Plugin) rufen `~/.agent-awake/bin/agent-awake` auf. Bei `start` laufen ein Wächter und `caffeinate -w <Wächter>`. Der Wächter endet bei `stop`, wenn der Agent-Prozess endet, nach dem Inaktivitäts-Timeout, bei Pause oder (falls eingestellt) im Akkubetrieb. Das funktioniert auch bei geschlossener App.

Vor der ersten Änderung an `~/.claude/settings.json` oder `~/.gemini/config/hooks.json` legt die App eine Sicherung `<datei>.agent-awake.bak` an. Ungültiges JSON wird nie überschrieben.

## Alles entfernen

„Alles entfernen …“ → „Ja, alles entfernen“ nimmt die Hooks und das Plugin heraus, beendet laufende Sessions und verschiebt `~/.agent-awake` in den Papierkorb. Die Sicherungsdateien bleiben liegen.

## Bekannte Einschränkungen

- Beim Zuklappen schläft der Mac trotzdem.
- Läuft ein Hintergrund-Befehl weiter, nachdem der Agent „fertig“ gemeldet hat, wird nicht mehr wach gehalten.
- Wurde eine Session durch Pause, Akkubetrieb oder Timeout beendet (etwa nach langem Warten auf eine Freigabe), wird erst beim nächsten `start` wieder wach gehalten. Bei Claude Code und OpenCode ist das in der Regel der nächste Prompt.
- Nach Esc meldet Claude Code kein „fertig“. Der Mac bleibt bis zum Timeout wach.
- Unterstützt wird nur OpenCode 2.x.
- `OPENCODE_CONFIG` wird nicht ausgewertet. `XDG_CONFIG_HOME` wird beachtet, sofern eine zsh-Login-Shell die Variable kennt.

## Noch auf dem Gerät zu prüfen

Bestätigt ist bisher: Die Claude-Code-Hooks erfassen eine Session, und `caffeinate` läuft nach dem Ende des Hook-Aufrufs weiter. Offen sind:

- Claude Code: Abbruch mit Esc; Beenden während der Arbeit
- Code-Tab der Claude-Desktop-App
- Antigravity (App und CLI): ob Hooks freigeschaltet werden müssen, ob der Matcher `.*` greift, `fullyIdle`
- OpenCode: Das Plugin wird geladen; ob Sessions erkannt werden, ist noch nicht bestätigt
- App: Rechte, Menüleiste, Mitteilungen, Pause, „Alles entfernen“
