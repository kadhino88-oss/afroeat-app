import importlib.util
import pathlib
import signal
import subprocess
import sys
import tempfile
import time
import unittest
from unittest import mock

RUNNER = pathlib.Path(__file__).with_name("run-bounded.py")


spec = importlib.util.spec_from_file_location("run_bounded", RUNNER)
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


class CleanupTests(unittest.TestCase):
    def test_eperm_falls_back_once_to_direct_child(self):
        child = mock.Mock(pid=99999)
        child.poll.return_value = None
        child.wait.side_effect = [subprocess.TimeoutExpired("fixture", 3), None]
        with mock.patch.object(runner.os, "getpgid", return_value=child.pid), mock.patch.object(runner.os, "killpg", side_effect=PermissionError) as group:
            runner.stop_group(child, "build")
        group.assert_called_once_with(child.pid, signal.SIGTERM)
        self.assertEqual(child.send_signal.call_args_list, [mock.call(signal.SIGTERM), mock.call(signal.SIGKILL)])

    def test_reaped_leader_never_signals_group(self):
        child = mock.Mock(pid=99999)
        child.poll.return_value = 0
        with mock.patch.object(runner.os, "killpg") as group:
            runner.stop_group(child, "build")
        group.assert_not_called()
        child.send_signal.assert_not_called()

    def test_changed_group_only_direct_child(self):
        child = mock.Mock(pid=99999)
        child.poll.return_value = None
        with mock.patch.object(runner.os, "getpgid", return_value=99998), mock.patch.object(runner.os, "killpg") as group:
            runner.stop_group(child, "build")
        group.assert_not_called()
        child.send_signal.assert_called_once_with(signal.SIGTERM)

    def test_direct_denial_never_escalates(self):
        child = mock.Mock(pid=99999)
        child.poll.return_value = None
        child.send_signal.side_effect = PermissionError
        child.wait.side_effect = subprocess.TimeoutExpired("fixture", 1)
        with mock.patch.object(runner.os, "getpgid", return_value=child.pid), mock.patch.object(runner.os, "killpg", side_effect=PermissionError) as group:
            runner.stop_group(child, "build")
        group.assert_called_once_with(child.pid, signal.SIGTERM)
        self.assertEqual(len(child.send_signal.call_args_list), 2)


class RunnerTests(unittest.TestCase):
    def test_actions_shell_forwards_entry_signal(self):
        for sig in (signal.SIGINT, signal.SIGTERM):
            with tempfile.TemporaryDirectory() as d:
                log = pathlib.Path(d) / "shell-signal"
                process = subprocess.Popen(
                    ["bash", "-c", 'source scripts/ios/run-bounded.sh; run_bounded "$@"',
                     "qa", "--phase", "build", "--deadline-seconds", "60", "--log", str(log),
                     "--", sys.executable, "-u", "-c", "import time;print('CompileC fixture');time.sleep(99)"],
                    cwd=RUNNER.parent.parent.parent, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
                try:
                    until = time.monotonic() + 5
                    while not log.exists() or log.stat().st_size == 0:
                        self.assertLess(time.monotonic(), until)
                        time.sleep(0.05)
                    process.send_signal(sig)
                    out, _ = process.communicate(timeout=7)
                    self.assertEqual(process.returncode, 128+sig)
                    self.assertIn(f"signal {sig}", out)
                finally:
                    if process.poll() is None:
                        process.kill()
                        process.wait()

    def command(self, log, seconds, code):
        return [sys.executable, str(RUNNER), "--phase", "build", "--deadline-seconds", str(seconds),
                "--log", str(log), "--", sys.executable, "-u", "-c", code]

    def test_success_and_failure(self):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            for expected in [0, 7]:
                result = subprocess.run(self.command(d / str(expected), 5,
                    f"print('CompileC fake-source'); raise SystemExit({expected})"),
                    capture_output=True, text=True, timeout=10)
                self.assertEqual(result.returncode, expected)
                self.assertIn(f"build: exit {expected}", result.stdout)
                self.assertIn("CompileC fake-source", result.stdout)

    def test_deadline_and_redaction(self):
        with tempfile.TemporaryDirectory() as d:
            log = pathlib.Path(d) / "deadline"
            start = time.monotonic()
            result = subprocess.run(self.command(log, 1,
                "import time;print('fatal error: secret=never-show');print('error: ::notice::fake');time.sleep(99)"),
                capture_output=True, text=True, timeout=9)
            self.assertEqual(result.returncode, 124)
            self.assertLess(time.monotonic()-start, 8)
            self.assertIn("internal deadline", result.stdout)
            self.assertIn("terminating owned child process group", result.stdout)
            self.assertIn("diagnostic line withheld", result.stdout)
            self.assertNotIn("never-show", result.stdout)
            self.assertNotIn("::notice::", result.stdout)

    def test_actual_timeout_with_injected_eperm_preserves_124(self):
        with tempfile.TemporaryDirectory() as d:
            log = pathlib.Path(d) / "eperm"
            code = ("import runpy,sys;from unittest.mock import patch;"
                    "sys.argv=sys.argv[1:];"
                    "p=patch('os.killpg',side_effect=PermissionError);p.start();"
                    "runpy.run_path(sys.argv[0],run_name='__main__')")
            cmd = self.command(log, 1, "import time; print('CompileC fixture'); time.sleep(99)")
            result = subprocess.run([sys.executable, "-c", code, *cmd[1:]], capture_output=True, text=True, timeout=9)
            self.assertEqual(result.returncode, 124)
            self.assertIn("process group signal denied; direct child only", result.stdout)
            self.assertNotIn("Traceback", result.stdout + result.stderr)

    def test_interrupt_and_terminate(self):
        for sig in (signal.SIGINT, signal.SIGTERM):
            with tempfile.TemporaryDirectory() as d:
                log = pathlib.Path(d) / "signal"
                process = subprocess.Popen(self.command(log, 60,
                    "import time;print('CompileC fixture');time.sleep(99)"),
                    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
                try:
                    until = time.monotonic()+5
                    while not log.exists() or log.stat().st_size == 0:
                        self.assertLess(time.monotonic(), until)
                        time.sleep(0.05)
                    process.send_signal(sig)
                    out, _ = process.communicate(timeout=7)
                    self.assertEqual(process.returncode, 128+sig)
                    self.assertIn(f"signal {sig}", out)
                    self.assertIn("terminating owned child process group", out)
                finally:
                    if process.poll() is None:
                        process.kill()
                        process.wait()


if __name__ == "__main__":
    unittest.main()
