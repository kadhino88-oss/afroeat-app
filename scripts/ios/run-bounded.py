"""Bound one QA subprocess, reporting limited diagnostics without publishing raw logs."""
import argparse
import os
from pathlib import Path
import re
import signal
import subprocess
import time

SELECT = re.compile(r"(^\*\* (?:BUILD|TEST)|^\s*(?:CompileC|SwiftCompile|Ld|PhaseScriptExecution)\s|(?:^|\s)(?:fatal )?error:|Multiple commands produce|duplicate output file|Test Case|Executed \d+ tests?|Destination UI not verified)", re.I)
SENSITIVE = re.compile(r"(?i)(token|secret|password|authorization|api[_-]?key|credential|bearer|https?://|(?:sk|pk)_(?:live|test)_)")
STOP_SIGNAL = 0


def signal_handler(signum, _frame):
    global STOP_SIGNAL
    STOP_SIGNAL = signum


def diagnostics(path, phase):
    print(f"{phase}: bounded diagnostics", flush=True)
    try:
        with path.open("rb") as f:
            f.seek(max(0, path.stat().st_size - 65536))
            lines = f.read(65536).decode("utf-8", "replace").splitlines()
        selected = [line for line in lines if SELECT.search(line)]
        print(f"{phase}: selected {min(len(selected), 12)} recent matching lines", flush=True)
        for line in selected[-12:]:
            if SENSITIVE.search(line):
                print("[diagnostic line withheld]", flush=True)
            else:
                # Never allow log text to invoke GitHub Actions workflow commands.
                line = " ".join(line.split()).replace("::", ": :")
                print(line[:220], flush=True)
    except OSError:
        print(f"{phase}: log unavailable", flush=True)


def stop_group(child, phase):
    # The child starts a new session. Never signal its former group after
    # reaping the leader, or retry a denied group operation as root.
    print(f"{phase}: terminating owned child process group", flush=True)
    if child.poll() is not None:
        print(f"{phase}: child already exited; no group signal", flush=True)
        return
    group_allowed = True

    def send(sig):
        nonlocal group_allowed
        if child.poll() is not None:
            return
        if group_allowed:
            try:
                if os.getpgid(child.pid) != child.pid:
                    group_allowed = False
                else:
                    os.killpg(child.pid, sig)
                    return
            except ProcessLookupError:
                return
            except PermissionError:
                group_allowed = False
                print(f"{phase}: process group signal denied; direct child only", flush=True)
        try:
            child.send_signal(sig)
        except ProcessLookupError:
            pass
        except PermissionError:
            print(f"{phase}: direct child signal denied; runner teardown required", flush=True)

    send(signal.SIGTERM)
    try:
        child.wait(timeout=3)
        return
    except subprocess.TimeoutExpired:
        pass
    send(signal.SIGKILL)
    try:
        child.wait(timeout=1)
    except subprocess.TimeoutExpired:
        print(f"{phase}: child still running; runner teardown required", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--phase", choices=["build", "test"], required=True)
    parser.add_argument("--deadline-seconds", type=int, required=True)
    parser.add_argument("--log", type=Path, required=True)
    parser.add_argument("command", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    command = args.command[1:] if args.command[:1] == ["--"] else args.command
    if not command or args.deadline_seconds < 1:
        parser.error("positive deadline and command are required")
    signal.signal(signal.SIGINT, signal_handler)
    signal.signal(signal.SIGTERM, signal_handler)
    start = time.monotonic()
    beat = start
    phase = args.phase
    with args.log.open("xb") as output:
        child = subprocess.Popen(command, stdout=output, stderr=subprocess.STDOUT, start_new_session=True)
        cleanup_attempted = False
        try:
            while True:
                now = time.monotonic()
                status = child.poll()
                if STOP_SIGNAL or now - start >= args.deadline_seconds:
                    reason = f"signal {STOP_SIGNAL}" if STOP_SIGNAL else "internal deadline"
                    print(f"{phase}: {reason} after {int(now-start)}s", flush=True)
                    diagnostics(args.log, phase)
                    cleanup_attempted = True
                    stop_group(child, phase)
                    return 128 + STOP_SIGNAL if STOP_SIGNAL else 124
                if status is not None:
                    print(f"{phase}: exit {status} after {int(now-start)}s", flush=True)
                    diagnostics(args.log, phase)
                    return status if status >= 0 else 128-status
                if now >= beat:
                    print(f"{phase}: elapsed {int(now-start)}s, log bytes {args.log.stat().st_size}", flush=True)
                    beat = now + 90
                time.sleep(0.2)
        finally:
            if not cleanup_attempted and child.poll() is None:
                stop_group(child, phase)


if __name__ == "__main__":
    raise SystemExit(main())
