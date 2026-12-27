# Source in the Actions entry shell so cancellation reaches the supervisor.
run_bounded() {
  python3 scripts/ios/run-bounded.py "$@" &
  local monitor=$!
  local status=0
  trap 'kill -INT "$monitor" 2>/dev/null || true; wait "$monitor" || true; exit 130' INT
  trap 'kill -TERM "$monitor" 2>/dev/null || true; wait "$monitor" || true; exit 143' TERM
  wait "$monitor" || status=$?
  trap - INT TERM
  return "$status"
}
