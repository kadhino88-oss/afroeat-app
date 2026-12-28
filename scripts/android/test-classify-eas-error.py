import importlib.util,pathlib,unittest,subprocess,sys,tempfile
p=pathlib.Path(__file__).with_name('classify-eas-error.py')
sp=importlib.util.spec_from_file_location('classifier',p);m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)
class Tests(unittest.TestCase):
 def test_missing_plugin(self):self.assertEqual(m.classify('PLUGIN_NOT_FOUND Failed to resolve plugin for module "expo-location"'), 'PROJECT_DEPENDENCY_MISSING')
 def test_auth(self):self.assertEqual(m.classify('Invalid access token'), 'AUTHENTICATION_UNAVAILABLE')
 def test_access(self):self.assertEqual(m.classify('403 Forbidden'), 'PROJECT_ACCESS_DENIED')
 def test_config(self):self.assertEqual(m.classify('Project config: owner mismatch'), 'PROJECT_CONFIG_MISMATCH')
 def test_network(self):self.assertEqual(m.classify('ENOTFOUND'), 'NETWORK_OR_SERVICE_UNAVAILABLE')
 def test_unclassified(self):self.assertEqual(m.classify('private url sentinel'), 'UNCLASSIFIED_ERROR')
 def test_no_raw_output(self):
  with tempfile.TemporaryDirectory() as d:
   f=pathlib.Path(d)/'error';f.write_text('403 Forbidden private-secret-sentinel https://example.invalid/token')
   out=subprocess.check_output([sys.executable,str(p),str(f)],text=True)
   self.assertEqual(out,'EAS_QA_REASON=PROJECT_ACCESS_DENIED\n')
if __name__=='__main__':unittest.main()
