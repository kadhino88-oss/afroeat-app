import importlib.util
import pathlib
import unittest
from unittest import mock
import tempfile
import subprocess
import sys
spec=importlib.util.spec_from_file_location("smoke",pathlib.Path(__file__).with_name("prebuilt-ui-smoke.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class TestOCR(unittest.TestCase):
    def test_role(self):
        self.assertTrue(m.evaluate(["Choose an area","Log in or sign up"],"role")[0])
        self.assertTrue(m.evaluate(["Choisir un espace","Connecte-toi ou inscris-toi"],"role")[0])
        self.assertFalse(m.evaluate(["Choose an area"],"role")[0])
    def test_cart(self):
        self.assertTrue(m.evaluate(["Mon panier","Ton panier est vide"],"cart")[0])
        self.assertFalse(m.evaluate(["Mon panier"],"cart")[0])
    def test_explore(self):
        self.assertTrue(m.evaluate(["Explorer AFROEAT","poulet mafé"],"explore")[0])
        self.assertFalse(m.evaluate(["poulet mafe"],"explore")[0])
    def test_confirmation_refused(self):
        self.assertEqual(m.evaluate(["My cart","Your cart is empty","Open in Afroeat?","Cancel"],"cart"),(False,"system-open-url-confirmation"))
    def test_unknown(self):
        with self.assertRaises(ValueError):m.evaluate(["anything"],"unknown")

class TestCaptureRetries(unittest.TestCase):
    PNG=b"\x89PNG\r\n\x1a\n"+b"0123456789abcdef0123456789"
    def test_timeout_then_real_capture_and_ocr_required(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            calls=[]
            def capture(*args,**kwargs):
                calls.append(args)
                if len(calls)==1:
                    pathlib.Path(args[-1]).write_bytes(self.PNG)
                    raise subprocess.TimeoutExpired("screenshot",60)
                pathlib.Path(args[-1]).write_bytes(self.PNG)
            with mock.patch.object(m,"sim",side_effect=capture),mock.patch.object(m,"ocr",return_value=["My cart","Your cart is empty"]) as ocr,mock.patch.object(m,"verify_process") as verify,mock.patch.object(m.time,"sleep"):
                m.wait_ui("fixture",root,"cart",123,"cart")
            self.assertEqual(len(calls),2)
            self.assertEqual(ocr.call_count,1)
            self.assertEqual(verify.call_count,2)
            self.assertFalse((root/"evidence/cart-attempt1.png").exists())
            self.assertTrue((root/"evidence/cart-attempt2.png").exists())
            self.assertFalse((root/"capture.partial.png").exists())
    def test_all_timeouts_cannot_pass_or_reuse_stale_png(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d);(root/"evidence").mkdir()
            stale=root/"evidence/cart-attempt1.png";stale.write_bytes(self.PNG)
            with mock.patch.object(m,"sim",side_effect=subprocess.TimeoutExpired("capture",60)),mock.patch.object(m,"ocr") as ocr,mock.patch.object(m,"verify_process") as verify,mock.patch.object(m.time,"sleep"):
                with self.assertRaises(RuntimeError):m.wait_ui("fixture",root,"cart",123,"cart")
            self.assertEqual(verify.call_count,3)
            ocr.assert_not_called()
            self.assertFalse(stale.exists())
            self.assertNotIn("PASS:",(root/"evidence/qa-journal.txt").read_text())
    def test_process_mismatch_after_timeout_aborts(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            with mock.patch.object(m,"sim",side_effect=subprocess.TimeoutExpired("capture",60)) as sim,mock.patch.object(m,"verify_process",side_effect=RuntimeError("PID changed")),mock.patch.object(m,"ocr") as ocr:
                with self.assertRaises(RuntimeError):m.wait_ui("fixture",root,"role",123,"role-1")
            self.assertEqual(sim.call_count,1)
            ocr.assert_not_called()
    def test_capture_without_expected_ui_fails(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            def capture(*args,**kwargs):pathlib.Path(args[-1]).write_bytes(self.PNG)
            with mock.patch.object(m,"sim",side_effect=capture),mock.patch.object(m,"ocr",return_value=["Something else"]) as ocr,mock.patch.object(m,"verify_process"),mock.patch.object(m.time,"sleep"):
                with self.assertRaises(RuntimeError):m.wait_ui("fixture",root,"cart",123,"cart")
            self.assertEqual(ocr.call_count,3)
            self.assertNotIn("PASS:",(root/"evidence/qa-journal.txt").read_text())
    def test_real_launchctl_label_format(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            with mock.patch.object(m,"sim",return_value="5154\t0\tUIKitApplication:com.bkentreprise.afroeat[f5ca][rb-legacy]\n"):
                m.verify_process("fixture",5154,root)
                with self.assertRaises(RuntimeError):m.verify_process("fixture",5155,root)
    def test_ocr_timeout_no_false_success(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            def capture(*args,**kwargs):pathlib.Path(args[-1]).write_bytes(self.PNG)
            with mock.patch.object(m,"sim",side_effect=capture),mock.patch.object(m,"ocr",side_effect=subprocess.TimeoutExpired("Vision",35)) as ocr,mock.patch.object(m,"verify_process"),mock.patch.object(m.time,"sleep"):
                with self.assertRaises(RuntimeError):m.wait_ui("fixture",root,"cart",123,"cart")
            self.assertEqual(ocr.call_count,3)
            self.assertNotIn("PASS:",(root/"evidence/qa-journal.txt").read_text())

    def test_real_subprocess_timeout_clears_partial_and_never_passes(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            def capture(*args,**kwargs):
                subprocess.run([sys.executable,"-c",
                    "import pathlib,sys,time;pathlib.Path(sys.argv[1]).write_bytes(bytes.fromhex(sys.argv[2]));time.sleep(2)",
                    args[-1],self.PNG.hex()],timeout=0.2,check=True)
            with mock.patch.object(m,"sim",side_effect=capture),mock.patch.object(m,"ocr") as ocr,mock.patch.object(m,"verify_process") as verify,mock.patch.object(m.time,"sleep"):
                with self.assertRaises(RuntimeError):m.wait_ui("fixture",root,"cart",123,"cart")
            self.assertEqual(verify.call_count,3)
            ocr.assert_not_called()
            self.assertFalse((root/"capture.partial.png").exists())
            self.assertEqual(list((root/"evidence").glob("*.png")),[])
            self.assertNotIn("PASS:",(root/"evidence/qa-journal.txt").read_text())
if __name__=="__main__":unittest.main()
