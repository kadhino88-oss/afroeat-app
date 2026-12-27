import importlib.util
from pathlib import Path
import unittest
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

if __name__ == "__main__":
    unittest.main()
