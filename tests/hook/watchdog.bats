load helpers

gone() { echo "[ ! -f \"$(marker claude s1)\" ]"; }

@test "Wächter endet, wenn der Agent-Prozess stirbt" {
  start_session s1
  kill $AGENT
  wait_until "$(gone)"
}

@test "Wächter endet nach dem Inaktivitäts-Timeout" {
  start_session s1
  touch -t 202001010000 "$(marker claude s1)"
  wait_until "$(gone)"
}

@test "beat frischt den Marker auf" {
  config '{"inactivityTimeoutMinutes": 999999999}'
  start_session s1
  touch -t 202001010000 "$(marker claude s1)"
  run bash -c "echo '{\"session_id\":\"s1\"}' | '$SCRIPT' beat claude"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ $(( $(date +%s) - $(date -r "$(marker claude s1)" +%s) )) -lt 5 ]
}

@test "beat ohne Marker startet die Session (schon laufender Agent)" {
  run bash -c "echo '{\"session_id\":\"s1\",\"hook_event_name\":\"PostToolUse\",\"cwd\":\"/tmp/proj\"}' | '$SCRIPT' beat claude"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ -f "$(marker claude s1)" ]
  grep -q '"cwd":"/tmp/proj"' "$(marker claude s1)"
  wait_until '[ -f "$AGENT_AWAKE_HOME/caffeinate.log" ]'
}

@test "beat ohne Marker über Umgebung (OpenCode) startet die Session" {
  AGENT_AWAKE_SESSION=s1 "$SCRIPT" beat opencode </dev/null
  [ -f "$(marker opencode s1)" ]
}

@test "Notification ohne Marker legt nichts an (kommt auch nach Stop)" {
  echo '{"session_id":"s1","hook_event_name":"Notification"}' | "$SCRIPT" beat claude
  [ ! -f "$(marker claude s1)" ]
}

@test "paused: beat ohne Marker legt nichts an" {
  config '{"paused": true}'
  echo '{"session_id":"s1","hook_event_name":"PostToolUse"}' | "$SCRIPT" beat claude
  [ ! -f "$(marker claude s1)" ]
}

@test "beat mit Marker startet kein zweites caffeinate" {
  start_session s1
  echo '{"session_id":"s1","hook_event_name":"PostToolUse"}' | "$SCRIPT" beat claude
  sleep 0.5
  [ "$(wc -l < "$AGENT_AWAKE_HOME/caffeinate.log")" -eq 1 ]
}

@test "Pause beendet laufende Session" {
  start_session s1
  config '{"paused": true}'
  wait_until "$(gone)"
}

@test "onlyOnAC: start auf Akku tut nichts" {
  config '{"onlyOnAC": true}'
  echo "Now drawing from 'Battery Power'" > "$BATS_TEST_TMPDIR/power"
  start_session s1
  [ ! -f "$(marker claude s1)" ]
}

@test "onlyOnAC: Wechsel auf Akku beendet Session" {
  config '{"onlyOnAC": true}'
  start_session s1
  [ -f "$(marker claude s1)" ]
  echo "Now drawing from 'Battery Power'" > "$BATS_TEST_TMPDIR/power"
  wait_until "$(gone)"
}

@test "stop beendet keinen fremden Prozess mit wiederverwendeter PID" {
  sleep 600 </dev/null >/dev/null 2>&1 3>&- & other=$!
  disown
  mkdir -p "$AGENT_AWAKE_HOME/sessions"
  echo "{\"agent\":\"claude\",\"sessionId\":\"s9\",\"agentPid\":$AGENT,\"watchdogPid\":$other,\"caffeinatePid\":$other,\"startedAt\":1,\"cwd\":\"/\"}" > "$(marker claude s9)"
  echo '{"session_id":"s9"}' | "$SCRIPT" stop claude
  kill -0 $other
  [ ! -f "$(marker claude s9)" ]
  kill $other
}
