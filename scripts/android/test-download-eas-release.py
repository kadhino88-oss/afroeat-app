import importlib.util,pathlib,unittest,copy,os,tempfile
from unittest import mock
spec=importlib.util.spec_from_file_location('download',pathlib.Path(__file__).with_name('download-eas-release.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def fixture():
 return dict(id=m.BUILD_ID,app=dict(id=m.PROJECT,slug='afroeat',ownerAccount={'name':'bk-entreprises-organization'}),platform='ANDROID',status='FINISHED',distribution='STORE',gitCommitHash=m.COMMIT,buildProfile='production',appVersion='1.0.0',appBuildVersion='11',appIdentifier='com.bkentreprise.afroeat',artifacts={'buildUrl':'https://expo.dev/artifacts/eas/FIXTURE.aab'})
class Tests(unittest.TestCase):
 def test_identity(self): self.assertEqual(m.artifact(fixture()),'https://expo.dev/artifacts/eas/FIXTURE.aab')
 def test_invalid_fields(self):
  for k in ('id','platform','status','distribution','gitCommitHash','buildProfile','appVersion','appBuildVersion','appIdentifier'):
   d=fixture();d[k]='not expected'
   with self.subTest(k=k),self.assertRaises(AssertionError):m.artifact(d)
 def test_wrong_project(self):
  d=fixture();d['app']['id']='fake'
  with self.assertRaises(AssertionError):m.artifact(d)
 def test_host_rejection(self):
  for url in ('http://expo.dev/artifacts/eas/FIXTURE.aab','https://evil.example/a.aab','https://expo.dev.evil.example/a.aab','https://expo.dev@evil.example/a.aab','https://expo.dev:8443/artifacts/eas/FIXTURE.aab','https://expo.dev/artifacts/eas/FIXTURE.aab?token=bad'):
   with self.subTest(url=url),self.assertRaises(ValueError):m.safe_url(url,True)
 def test_redirect_allowlist(self):
  self.assertEqual(m.safe_url('https://wf-artifacts.eascdn.net/authorized-file'),'https://wf-artifacts.eascdn.net/authorized-file')
  with self.assertRaises(ValueError):m.safe_url('https://external.invalid/authorized-file')
 def test_token_never_available_in_download(self):
  with mock.patch.dict(os.environ,{'EXPO_TOKEN':'sentinel'}),self.assertRaises(RuntimeError):m.download(pathlib.Path('nonexistent'),pathlib.Path('nonexistent'))
if __name__=='__main__':unittest.main()
