load helpers

feed() { echo "$1" | "$SCRIPT" "$2" "$3"; }

@test "Antigravity: conversationId wird Session-ID" {
  feed '{"conversationId":"c1"}' start antigravity
  [ -f "$(marker antigravity c1)" ]
}

@test "Antigravity: Stop mit fullyIdle false hält wach" {
  feed '{"conversationId":"c1"}' start antigravity
  feed '{"conversationId":"c1","fullyIdle":false}' stop antigravity
  [ -f "$(marker antigravity c1)" ]
}

@test "Antigravity: Stop mit fullyIdle true beendet" {
  feed '{"conversationId":"c1"}' start antigravity
  feed '{"conversationId":"c1","fullyIdle":true}' stop antigravity
  [ ! -f "$(marker antigravity c1)" ]
}

@test "OpenCode: Session-ID aus AGENT_AWAKE_SESSION, stdin wird nicht gelesen" {
  echo '{"session_id":"falsch"}' | AGENT_AWAKE_SESSION=ses_1 "$SCRIPT" start opencode
  [ -f "$(marker opencode ses_1)" ]
}

@test "gefährliche Session-ID wird bereinigt" {
  feed '{"session_id":"../../evil id"}' start claude
  [ -f "$AGENT_AWAKE_HOME/sessions/claude-.._.._evil_id.json" ]
  [ "$(find "$BATS_TEST_TMPDIR" -name '*evil*' | wc -l)" -eq 1 ]
}

@test "fehlende Session-ID → unknown-<agentPid>" {
  feed '{}' start claude
  [ -f "$(marker claude "unknown-$AGENT")" ]
}

@test "ohne cwd im stdin gilt das Arbeitsverzeichnis, korrekt maskiert" {
  dir="$BATS_TEST_TMPDIR/mit \"Quote\""
  mkdir -p "$dir"
  (cd "$dir" && feed '{"session_id":"s1"}' start claude)
  "$SCRIPT" status | node -e 'const a=JSON.parse(require("fs").readFileSync(0,"utf8")); if(!a[0].cwd.endsWith("mit \"Quote\"")) process.exit(1)'
}

@test "_resolve überspringt Shells und findet den Agent" {
  printf '300 200 sh\n200 150 -zsh\n150 100 /bin/bash\n100 1 claude\n' > "$BATS_TEST_TMPDIR/ps.tab"
  AGENT_AWAKE_PS="$BATS_TEST_DIRNAME/fake-ps" run "$SCRIPT" _resolve 300
  [ "$output" = "100" ]
}

@test "_resolve nimmt node als Agent" {
  printf '300 100 sh\n100 1 node\n' > "$BATS_TEST_TMPDIR/ps.tab"
  AGENT_AWAKE_PS="$BATS_TEST_DIRNAME/fake-ps" run "$SCRIPT" _resolve 300
  [ "$output" = "100" ]
}

@test "_resolve ohne Agent fällt auf die Start-PID zurück" {
  printf '300 200 sh\n200 1 zsh\n' > "$BATS_TEST_TMPDIR/ps.tab"
  AGENT_AWAKE_PS="$BATS_TEST_DIRNAME/fake-ps" run "$SCRIPT" _resolve 300
  [ "$output" = "300" ]
}

@test "ohne AGENT_AWAKE_PID wird ein lebender Agent-Prozess gekoppelt" {
  unset AGENT_AWAKE_PID
  feed '{"session_id":"s1"}' start claude
  pid=$(sed -nE 's/.*"agentPid":([0-9]+).*/\1/p' "$(marker claude s1)")
  case "$(ps -o comm= -p "$pid")" in
    *sh) false ;;
  esac
}

@test "version gibt die Version aus" {
  run "$SCRIPT" version
  [ "$output" = "__VERSION__" ]
}
