import importlib.util
from pathlib import Path
import unittest
from unittest import mock
import subprocess
from xml.sax.saxutils import quoteattr

spec = importlib.util.spec_from_file_location("smoke", Path(__file__).with_name("native-smoke.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


def xml(*labels, package=m.PACKAGE, cls="android.widget.TextView", attr="text"):
    return "<hierarchy>" + "".join("<node package="+quoteattr(package)+" class="+quoteattr(cls)+" "+attr+"="+quoteattr(label)+"/>" for label in labels) + "</hierarchy>"


class TestUI(unittest.TestCase):
    def test_exact_role_bilingual(self):
        for lang in [("Choose an area","Log in or sign up in the area that matches your activity."),
                     ("Choisir un espace","Connecte-toi ou inscris-toi dans le bloc qui correspond à ton activité.")]:
            self.assertTrue(m.verify_ui(xml(*lang),"role"))
    def test_cart_requires_both_labels(self):
        self.assertTrue(m.verify_ui(xml("My cart","Your cart is empty"),"cart"))
        self.assertFalse(m.verify_ui(xml("My cart"),"cart"))
    def test_foreign_ui_does_not_match(self):
        self.assertFalse(m.verify_ui(xml("My cart","Your cart is empty",package="com.android.systemui"),"cart"))
    def test_explore_actual_editable_value(self):
        self.assertTrue(m.verify_ui(xml("poulet mafe",cls="android.widget.EditText"),"explore"))
        self.assertFalse(m.verify_ui(xml("poulet mafe"),"explore"))
        self.assertFalse(m.verify_ui(xml("poulet",cls="android.widget.EditText"),"explore"))
    def test_content_description_valid_role_labels(self):
        self.assertTrue(m.verify_ui(xml("Mon panier","Ton panier est vide",attr="content-desc"),"cart"))
    def test_unknown_phase_rejected(self):
        with self.assertRaises(ValueError):
            m.verify_ui(xml("anything"),"other")

class TestLaunch(unittest.TestCase):
    def test_launcher_explicit_after_exact_manifest_resolution(self):
        with mock.patch.object(m,"adb",side_effect=["priority=0\n"+m.COMPONENT+"\n","Status: ok\n"]) as adb:
            m.launch()
        self.assertEqual(adb.call_args_list,[
            mock.call("shell","cmd","package","resolve-activity","--brief","--query-flags","0",*m.LAUNCHER_INTENT,"-p",m.PACKAGE),
            mock.call("shell","am","start","-W",*m.LAUNCHER_INTENT,"-n",m.COMPONENT,timeout=45)])
    def test_missing_or_foreign_activity_prevents_launch(self):
        with mock.patch.object(m,"adb",return_value="No activity found") as adb:
            with self.assertRaises(RuntimeError):m.launch()
            self.assertEqual(adb.call_count,1)
    def test_view_remains_implicit_package_scoped(self):
        with mock.patch.object(m,"adb",side_effect=[m.COMPONENT,"Status: ok"]) as adb:
            m.open_link("afroeat://cart")
        self.assertEqual(adb.call_args_list[1],mock.call("shell","am","start","-W",*m.VIEW_INTENT,"-d","afroeat://cart","-p",m.PACKAGE,timeout=45))
    def test_adb_error_captures_safe_diagnostic_without_secret(self):
        result=subprocess.CompletedProcess(["adb"],1,stdout="Error: unable to resolve Intent\nError: token=sensitive\n")
        with mock.patch.object(m.subprocess,"run",return_value=result):
            with self.assertRaises(subprocess.SubprocessError) as ex:
                m.adb("shell","am","start")
        self.assertIn("unable to resolve Intent",str(ex.exception))
        self.assertNotIn("sensitive",str(ex.exception))

if __name__ == "__main__":
    unittest.main()
