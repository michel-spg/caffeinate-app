load helpers

field() { sed -nE "s/.*\"$2\":([0-9]+).*/\1/p" "$1"; }

@test "start legt Marker an und startet caffeinate -i -w <Wächter>" {
  run bash -c "echo '{\"session_id\":\"s1\",\"cwd\":\"/tmp/proj\"}' | '$SCRIPT' start claude"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ -f "$(marker claude s1)" ]
  grep -q "\"agentPid\":$AGENT" "$(marker claude s1)"
  grep -q '"cwd":"/tmp/proj"' "$(marker claude s1)"
  wait_until '[ -f "$AGENT_AWAKE_HOME/caffeinate.log" ]'
  grep -Eq '^-i -w [0-9]+$' "$AGENT_AWAKE_HOME/caffeinate.log"
}

@test "start ist idempotent" {
  start_session s1
  start_session s1
  sleep 0.5
  [ "$(wc -l < "$AGENT_AWAKE_HOME/caffeinate.log")" -eq 1 ]
  [ "$(ls "$AGENT_AWAKE_HOME/sessions" | wc -l)" -eq 1 ]
}

@test "gleichzeitige starts derselben Session ergeben genau ein caffeinate" {
  for i in 1 2 3 4 5; do (echo '{"session_id":"s1"}' | "$SCRIPT" start claude) 3>&- & done
  wait_until '[ -f "$(marker claude s1)" ]'
  sleep 1.5
  [ "$(wc -l < "$AGENT_AWAKE_HOME/caffeinate.log")" -eq 1 ]
}

@test "stop entfernt Marker und beendet Wächter und caffeinate" {
  start_session s1
  wpid=$(field "$(marker claude s1)" watchdogPid)
  cpid=$(field "$(marker claude s1)" caffeinatePid)
  kill -0 "$cpid"
  echo '{"session_id":"s1"}' | "$SCRIPT" stop claude
  [ ! -f "$(marker claude s1)" ]
  wait_until "! kill -0 $wpid 2>/dev/null"
  wait_until "! kill -0 $cpid 2>/dev/null"
}

@test "status gibt aktive Sessions als JSON-Array aus" {
  start_session s1
  start_session s2
  run "$SCRIPT" status
  [ "$status" -eq 0 ]
  [ "${output:0:1}" = "[" ]
  [ "$(echo "$output" | grep -o '"sessionId"' | wc -l)" -eq 2 ]
  echo "$output" | node -e 'JSON.parse(require("fs").readFileSync(0,"utf8"))'
}

@test "status räumt Marker mit totem Wächter auf" {
  mkdir -p "$AGENT_AWAKE_HOME/sessions"
  echo "{\"agent\":\"claude\",\"sessionId\":\"s9\",\"agentPid\":$AGENT,\"watchdogPid\":999999,\"caffeinatePid\":999999,\"startedAt\":1,\"cwd\":\"/\"}" > "$(marker claude s9)"
  run "$SCRIPT" status
  [ "$output" = "[]" ]
  [ ! -f "$(marker claude s9)" ]
}

@test "keepDisplayOn nutzt -di" {
  config '{"keepDisplayOn": true}'
  start_session s1
  wait_until '[ -f "$AGENT_AWAKE_HOME/caffeinate.log" ]'
  grep -Eq '^-di -w [0-9]+$' "$AGENT_AWAKE_HOME/caffeinate.log"
}

@test "paused: start tut nichts" {
  config '{"paused": true}'
  start_session s1
  sleep 0.3
  [ ! -f "$(marker claude s1)" ]
  [ ! -f "$AGENT_AWAKE_HOME/caffeinate.log" ]
}

@test "stop-all beendet alle Sessions" {
  start_session s1
  start_session s2
  c1=$(field "$(marker claude s1)" caffeinatePid)
  c2=$(field "$(marker claude s2)" caffeinatePid)
  "$SCRIPT" stop-all
  [ ! -f "$(marker claude s1)" ]
  [ ! -f "$(marker claude s2)" ]
  wait_until "! kill -0 $c1 2>/dev/null"
  wait_until "! kill -0 $c2 2>/dev/null"
}

@test "unbekannter Befehl endet mit 0 und ohne Ausgabe" {
  run "$SCRIPT" quatsch claude
  [ "$status" -eq 0 ]; [ -z "$output" ]
}

@test "start legt fehlende Ordner selbst an" {
  [ ! -d "$AGENT_AWAKE_HOME" ]
  start_session s1
  [ -f "$(marker claude s1)" ]
}

stale_lock() {
  mkdir -p "$AGENT_AWAKE_HOME/locks/claude-$1.lock"
  touch -t 202001010000 "$AGENT_AWAKE_HOME/locks/claude-$1.lock"
}

@test "verwaiste Sperre blockiert start nicht" {
  stale_lock s1
  start_session s1
  [ -f "$(marker claude s1)" ]
  [ ! -d "$AGENT_AWAKE_HOME/locks/claude-s1.lock" ]
}

@test "verwaiste Sperre blockiert stop nicht" {
  start_session s1
  stale_lock s1
  echo '{"session_id":"s1"}' | "$SCRIPT" stop claude
  [ ! -f "$(marker claude s1)" ]
}

@test "frische Sperre wird nicht gebrochen" {
  mkdir -p "$AGENT_AWAKE_HOME/locks/claude-s1.lock"
  start_session s1
  [ ! -f "$(marker claude s1)" ]
  [ -d "$AGENT_AWAKE_HOME/locks/claude-s1.lock" ]
}
