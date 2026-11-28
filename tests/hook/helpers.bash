setup() {
  export AGENT_AWAKE_HOME="$BATS_TEST_TMPDIR/aa"
  export AGENT_AWAKE_INTERVAL=1
  echo "Now drawing from 'AC Power'" > "$BATS_TEST_TMPDIR/power"
  export AGENT_AWAKE_POWER_CMD="cat $BATS_TEST_TMPDIR/power"
  export AGENT_AWAKE_CAFFEINATE="$BATS_TEST_TMPDIR/fake-caffeinate"
  cat > "$AGENT_AWAKE_CAFFEINATE" <<'FAKE'
#!/bin/bash
echo "$*" >> "$AGENT_AWAKE_HOME/caffeinate.log"
while [ $# -gt 0 ]; do [ "$1" = "-w" ] && pid="$2"; shift; done
while kill -0 "$pid" 2>/dev/null; do sleep 0.2; done
FAKE
  chmod +x "$AGENT_AWAKE_CAFFEINATE"
  sleep 600 </dev/null >/dev/null 2>&1 3>&- & AGENT=$!
  disown
  export AGENT_AWAKE_PID=$AGENT
  unset AGENT_AWAKE_SESSION
  SCRIPT="$BATS_TEST_DIRNAME/../../hooks/agent-awake"
}

teardown() {
  "$SCRIPT" stop-all </dev/null || true
  kill "$AGENT" 2>/dev/null || true
}

wait_until() {
  local i
  for i in $(seq 1 25); do
    eval "$1" && return 0
    sleep 0.2
  done
  echo "Bedingung nicht erfüllt: $1" >&2
  return 1
}

marker() {
  echo "$AGENT_AWAKE_HOME/sessions/$1-$2.json"
}

start_session() {
  echo "{\"session_id\":\"$1\"}" | "$SCRIPT" start claude
}

config() {
  mkdir -p "$AGENT_AWAKE_HOME"
  echo "$1" > "$AGENT_AWAKE_HOME/config.json"
}
