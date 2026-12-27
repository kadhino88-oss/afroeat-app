import importlib.util
import pathlib
import unittest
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
if __name__=="__main__":unittest.main()
