# Agent Awake – Anleitung

Agent Awake hält deinen Mac wach, solange Claude Code, Antigravity oder OpenCode **arbeiten**. Danach darf er wieder normal schlafen. Eine geöffnete Session, in der nichts passiert, hält ihn nicht wach.

> **Stand 2026-11-28:** Bestätigt ist bisher nur die Erkennung von Claude Code. OpenCode (nur Version 2.x) und Antigravity sind noch nicht bestätigt. Die veröffentlichte App ist noch Version 0.1.0: Klicke bei OpenCode nicht auf „Reparieren“, bis 0.1.1 veröffentlicht ist. Verhält sich etwas anders als hier beschrieben, hilft der Abschnitt [Wenn etwas nicht klappt](#wenn-etwas-nicht-klappt).

## Installieren und einrichten

1. Öffne <https://claude.ai/artifact/7VQnJs5PndSi5fUvrDsrbx> in der **Claude-Desktop-App**. Im Browser lässt sich die App nicht installieren. Das Artefakt ist privat, du musst also mit deinem Konto angemeldet sein.
2. Wähle im Menü des Artefakts **„Als App installieren“**.
3. Klicke in der neuen App auf **„Einrichten“** und erlaube die Rechte:

   | Recht | Wofür |
   |---|---|
   | Voller Zugriff | Skript installieren, Agent-Konfigurationen ändern, Status abfragen |
   | Menüleiste | Symbol in der Menüleiste |
   | Mitteilungen | Meldungen beim Wechsel zwischen wach und ruhig |

   Ohne vollen Zugriff funktioniert die App nicht.
4. Schalte unter **Agents** jeden Agent ein, den du nutzt.
5. **Starte laufende Agent-Sessions neu**, damit sie die neuen Hooks bzw. das Plugin laden.

Bei Antigravity kann es sein, dass du die Hooks zusätzlich unter *Customizations → Hooks* freigeben musst.

## Im Alltag

Du musst nichts weiter tun. Sobald ein Agent an einem Prompt arbeitet, bleibt der Mac wach. Das gilt **auch, wenn die App geschlossen oder beendet ist**. Die App brauchst du nur, um den Status zu sehen oder etwas zu ändern.

**Den Deckel offen lassen:** Beim Zuklappen schläft der Mac trotzdem.

### Menüleiste

| Symbol | Bedeutung |
|---|---|
| gefüllte Tasse mit Zahl | Der Mac wird wach gehalten. Die Zahl gibt die arbeitenden Sessions an. |
| leere Tasse | Kein Agent arbeitet. |
| durchgestrichene Tasse | Pausiert. |

Ein Klick zeigt die laufenden Sessions mit Agent, Projektordner und Dauer. Darunter stehen **„Pausieren“** bzw. **„Fortsetzen“** und **„Agent Awake öffnen …“**.

Wenn du das Fenster der installierten App schließt, bleibt das Symbol in der Menüleiste. Beendest du die App ganz, verschwindet es. Das Wachhalten läuft weiter.

### Fenster

Oben steht der Status (**Wach**, **Ruhig** oder **Pausiert**), darunter die laufenden Sessions. Die Anzeige wird etwa alle 3 Sekunden aktualisiert.

## Agents ein- und ausschalten

| Anzeige | Bedeutung | Was tun |
|---|---|---|
| **aktiv** | Eingerichtet | nichts |
| **verfügbar** | Gefunden, aber ausgeschaltet | bei Bedarf einschalten |
| **nicht gefunden** | Kein Konfigurationsordner vorhanden | Agent installieren und einmal starten, dann die App neu laden oder neu öffnen |
| **weicht ab** | Der Eintrag ist unvollständig, verändert oder veraltet | **„Reparieren“** klicken |
| Fehlermeldung | Die Konfigurationsdatei ist nicht lesbar oder kein gültiges JSON | Datei von Hand korrigieren, dann die App neu laden |

Die App ändert nur ihre eigenen Einträge. Deine anderen Hooks und Einstellungen bleiben erhalten. Vor der ersten Änderung an einer JSON-Datei legt sie daneben eine Sicherung mit der Endung `.agent-awake.bak` an.

Änderst du eine Konfiguration von Hand, während die App läuft, zeigt sie das erst nach dem Neuladen oder nach der nächsten Aktion in der App.

## Pausieren

**„Pausieren“** schaltet das Wachhalten ab, ohne etwas zu deinstallieren. Laufende Sessions enden innerhalb von etwa 30 Sekunden.

Nach **„Fortsetzen“** greift das Wachhalten beim nächsten Arbeitsbeginn. Bei Claude Code und OpenCode ist das in der Regel dein nächster Prompt. Eine Aufgabe, die gerade läuft, wird nicht unbedingt wieder erfasst.

## Einstellungen

| Einstellung | Standard | Wirkung |
|---|---|---|
| **Bildschirm anlassen** | aus | Auch der Bildschirm bleibt an. Gilt für Sessions, die danach beginnen. |
| **Nur am Netzteil** | aus | Im Akkubetrieb wird nicht wach gehalten. Wechselst du auf Akku, endet das Wachhalten innerhalb von etwa 30 Sekunden. |
| **Ohne Lebenszeichen aufgeben nach** | 30 min | Meldet ein Agent so lange nichts, darf der Mac wieder schlafen. Möglich sind 5 bis 240 Minuten. |
| **Mitteilungen** | aus | Meldet, wenn der Mac wach gehalten wird und wenn er wieder normal schläft. Nur solange die App läuft. |

### Wozu der Timeout da ist

Brichst du Claude Code mit **Esc** ab, meldet es nicht „fertig“. Der Mac bleibt dann bis zum Timeout wach.

Der Timeout gilt auch, während ein Agent **auf deine Freigabe wartet**. Antwortest du erst danach, wird für diese Aufgabe womöglich nicht mehr wach gehalten. Wenn du oft lange weg bist oder einzelne Befehle sehr lange laufen, stelle den Wert höher.

## Grenzen

- **Zugeklappter Mac:** Er schläft.
- **Hintergrund-Befehle:** Meldet der Agent „fertig“, während ein Befehl noch im Hintergrund läuft, wird nicht weiter wach gehalten.
- **Cloud-Sessions:** Nur Agents, die auf diesem Mac laufen, werden erkannt.

## Aktualisieren

Wird eine neue Version veröffentlicht, fragt die App die Rechte erneut ab. Klicke dafür auf **„Einrichten“**. Skript und OpenCode-Plugin werden dabei aktualisiert. Zeigt ein Agent danach **„weicht ab“**, klicke auf **„Reparieren“**.

## Entfernen

1. Klicke auf **„Alles entfernen …“**.
2. Lies den Hinweis und bestätige mit **„Ja, alles entfernen“**.

Damit verschwinden die Hooks und das OpenCode-Plugin, laufende Sessions werden beendet und der Ordner `~/.agent-awake` kommt in den Papierkorb. Die Sicherungsdateien (`.agent-awake.bak`) und die installierte App selbst bleiben bestehen. Meldet die App, dass sich nicht alles entfernen ließ, prüfe die genannte Datei von Hand.

Entferne die Einträge immer zuerst auf diesem Weg und lösche erst danach die App. Das Wachhalten funktioniert nämlich auch ohne die App weiter.

## Wenn etwas nicht klappt

### Prüfen, ob der Mac wach gehalten wird

Lass einen Agent arbeiten und führe im Terminal aus:

```sh
pmset -g assertions | grep -i caffeinate
```

Während der Arbeit sollte ein Eintrag mit `PreventUserIdleSystemSleep` erscheinen. Auch andere Programme verwenden `caffeinate`. Ob eine Session von Agent Awake stammt, zeigt dieser Befehl:

```sh
~/.agent-awake/bin/agent-awake status
```

`[]` bedeutet, dass Agent Awake gerade keine Session führt. Sonst steht in jedem Eintrag unter `caffeinatePid` die Prozessnummer, die auch bei `pmset` auftaucht.

### Häufige Fälle

| Problem | Mögliche Ursache und Lösung |
|---|---|
| Agent arbeitet, die App zeigt „Ruhig“ | Agent ist nicht „aktiv“; Session wurde vor dem Einschalten gestartet (neu starten); App ist pausiert; „Nur am Netzteil“ ist an und der Mac läuft auf Akku |
| Mac bleibt nach Esc wach | Normal bis zum Timeout. Sofort beenden mit „Pausieren“ |
| Die Seite zeigt nur einen Hinweistext | Sie läuft nicht als installierte App. Siehe [Installieren](#installieren-und-einrichten) |
| „Mitteilungen sind für diese App nicht erlaubt.“ | Recht in den Berechtigungen der App freigeben |

Alle laufenden Sessions kannst du im Terminal so beenden:

```sh
~/.agent-awake/bin/agent-awake stop-all
```

### Fehler melden

Hilfreich sind die Ausgaben der beiden Prüfbefehle, die Anzeige des Agents in der App und der Inhalt des Fehlerprotokolls:

```sh
cat ~/.agent-awake/log
```
