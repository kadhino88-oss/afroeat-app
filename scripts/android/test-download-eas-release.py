import importlib.util,pathlib,unittest,copy,os,tempfile,subprocess,sys,json,io,hashlib,urllib.error
from unittest import mock
from contextlib import redirect_stdout
spec=importlib.util.spec_from_file_location('download',pathlib.Path(__file__).with_name('download-eas-release.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def fixture():
 return dict(id=m.BUILD_ID,app=dict(id=m.PROJECT,slug='afroeat',ownerAccount={'name':'bk-entreprises-organization'}),platform='ANDROID',status='FINISHED',distribution='STORE',gitCommitHash=m.COMMIT,buildProfile='production',appVersion='1.0.0',appBuildVersion='11',appIdentifier='com.bkentreprise.afroeat',artifacts={'buildUrl':'https://expo.dev/artifacts/eas/FIXTURE.aab'})
class Tests(unittest.TestCase):
 def setUp(self):
  self._capture=redirect_stdout(io.StringIO());self._capture.__enter__();self.addCleanup(self._capture.__exit__,None,None,None)
 def error(self,code,fn,*args):
  with self.assertRaises(m.GuardError) as x:fn(*args)
  self.assertEqual(x.exception.code,code)
 def test_identity(self):self.assertEqual(m.artifact(fixture()),'https://expo.dev/artifacts/eas/FIXTURE.aab')
 def test_invalid_fields(self):
  for k,code in dict(id='BUILD_ID',platform='PLATFORM',status='STATUS',distribution='DISTRIBUTION',gitCommitHash='COMMIT',buildProfile='PROFILE',appVersion='APP_VERSION',appBuildVersion='BUILD_VERSION',appIdentifier='APP_IDENTIFIER').items():
   for missing in [False,True]:
    d=fixture()
    if missing:del d[k]
    else:d[k]='private-sentinel'
    with self.subTest(k=k,missing=missing):self.error(code,m.artifact,d)
 def test_wrong_project(self):
  for k,code in [('id','PROJECT_ID'),('slug','PROJECT_SLUG'),('ownerAccount','PROJECT_OWNER')]:
   d=fixture();d['app'][k]='private-sentinel'
   with self.subTest(k=k):self.error(code,m.artifact,d)
 def test_bad_shape(self):
  self.error('METADATA_SHAPE',m.artifact,[])
  d=fixture();d['artifacts']=[]
  self.error('ARTIFACT_SHAPE',m.artifact,d)
 def test_url_guards(self):
  for url,code in [('http://expo.dev/artifacts/eas/FIXTURE.aab','URL_PROTOCOL'),('https://evil.example/a.aab','URL_HOST'),('https://expo.dev.evil.example/a.aab','URL_HOST'),('https://expo.dev@evil.example/a.aab','URL_HOST'),('https://u@expo.dev/artifacts/eas/FIXTURE.aab','URL_CREDENTIALS'),('https://expo.dev:8443/artifacts/eas/FIXTURE.aab','URL_PORT'),('https://expo.dev/artifacts/eas/FIXTURE.aab?token=bad','URL_INITIAL_QUERY'),('https://expo.dev/artifacts/eas/FIXTURE.aab#frag','URL_FRAGMENT'),('https://expo.dev/not-artifact.aab','URL_INITIAL_PATH'),('https://wf-artifacts.eascdn.net/authorized-file','URL_INITIAL_HOST')]:
   with self.subTest(code=code):self.error(code,m.safe_url,url,True)
 def test_redirect_allowlist(self):
  self.assertEqual(m.safe_url('https://wf-artifacts.eascdn.net/authorized-file'),'https://wf-artifacts.eascdn.net/authorized-file')
  self.error('REDIRECT_HOST',m.Redirect().redirect_request,None,None,302,'',{},'https://external.invalid/authorized-file')
 def test_token_never_available(self):
  with mock.patch.dict(os.environ,{'EXPO_TOKEN':'sentinel'}):self.error('TOKEN_PRESENT',m.download,pathlib.Path('nonexistent'),pathlib.Path('nonexistent'))
 def test_bad_metadata_file(self):
  with tempfile.TemporaryDirectory() as d:
   f=pathlib.Path(d)/'meta';self.error('METADATA_FILE',m.read_metadata,f)
   for raw in [b'{invalid',b'\xff']:
    f.write_bytes(raw);self.error('METADATA_JSON',m.read_metadata,f)
 def test_http_codes(self):
  with tempfile.TemporaryDirectory() as d:
   f=pathlib.Path(d)/'meta';f.write_text(json.dumps(fixture()))
   out=pathlib.Path(d)/'aab'
   for status,code in [(401,'HTTP_DENIED'),(403,'HTTP_DENIED'),(404,'HTTP_NOT_FOUND'),(429,'HTTP_RATE_LIMIT'),(503,'HTTP_OTHER')]:
    opener=mock.Mock();opener.open.side_effect=urllib.error.HTTPError('https://sensitive.invalid/token',status,'private-message',{},None)
    with mock.patch.object(m.urllib.request,'build_opener',return_value=opener):self.error(code,m.download,f,out)
 def test_download_validation(self):
  with tempfile.TemporaryDirectory() as d:
   f=pathlib.Path(d)/'meta';f.write_text(json.dumps(fixture()));out=pathlib.Path(d)/'aab'
   class Response(io.BytesIO):
    def geturl(self):return 'https://wf-artifacts.eascdn.net/sentinel'
   for body,size,sha,code in [(b'abcd',3,'x','SIZE_LIMIT'),(b'ab',3,'x','SIZE_MISMATCH'),(b'abc',3,'x','SHA_MISMATCH'),(b'abc',3,hashlib.sha256(b'abc').hexdigest(),None)]:
    opener=mock.Mock();opener.open.return_value=Response(body)
    with mock.patch.object(m.urllib.request,'build_opener',return_value=opener),mock.patch.object(m,'SIZE',size),mock.patch.object(m,'SHA',sha):
     if code:self.error(code,m.download,f,out);self.assertFalse(out.exists())
     else:m.download(f,out);self.assertEqual(out.read_bytes(),body)
    self.assertFalse(out.with_suffix('.partial').exists())
 def test_cli_emits_fixed_enum_no_values(self):
  with tempfile.TemporaryDirectory() as d:
   f=pathlib.Path(d)/'meta';data=fixture();data['id']='https://secret.invalid/sensitive';f.write_text(json.dumps(data))
   result=subprocess.run([sys.executable,str(pathlib.Path(m.__file__)),str(f),str(pathlib.Path(d)/'aab')],capture_output=True,text=True)
   self.assertEqual(result.returncode,1);self.assertEqual(result.stderr,'EAS_ARTIFACT_QA_REASON=BUILD_ID\n');self.assertEqual(result.stdout,'')
if __name__=='__main__':unittest.main()
