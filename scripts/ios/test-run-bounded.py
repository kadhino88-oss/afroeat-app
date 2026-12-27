import pathlib
import signal
import subprocess
import sys
import tempfile
import time
import unittest

RUNNER = pathlib.Path(__file__).with_name("run-bounded.py")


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
