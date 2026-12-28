"""Fetch only the expected finished EAS artifact. Emit fixed diagnostic codes only."""
import json, pathlib, hashlib, urllib.request, urllib.parse, urllib.error, sys, re, os, socket
BUILD_ID='f696eff5-9bee-4154-ab6a-d46416b895af'
PROJECT='e2648096-d74c-4732-96e0-ce31af47e9f8'
COMMIT='c658583c3de16e03009c7ac6df7b0a2b472e71b3'
SHA='60095cf1b6d1e04c30d1175ee065c4261a9a4e1ce39bffacfe3d4a70f61bfcf0'
SIZE=96800952
HOSTS={'expo.dev','wf-artifacts.eascdn.net'}
CODES=frozenset('TOKEN_PRESENT METADATA_FILE METADATA_JSON METADATA_SHAPE BUILD_ID PROJECT_ID PROJECT_SLUG PROJECT_OWNER PLATFORM STATUS DISTRIBUTION COMMIT PROFILE APP_VERSION BUILD_VERSION APP_IDENTIFIER ARTIFACT_SHAPE URL_TYPE URL_PROTOCOL URL_HOST URL_CREDENTIALS URL_PORT URL_FRAGMENT URL_INITIAL_HOST URL_INITIAL_PATH URL_INITIAL_QUERY REDIRECT_POLICY REDIRECT_TYPE REDIRECT_PROTOCOL REDIRECT_HOST REDIRECT_CREDENTIALS REDIRECT_PORT REDIRECT_FRAGMENT HTTP_DENIED HTTP_NOT_FOUND HTTP_RATE_LIMIT HTTP_OTHER NETWORK_TIMEOUT NETWORK_OTHER SIZE_LIMIT SIZE_MISMATCH SHA_MISMATCH LOCAL_IO UNCLASSIFIED'.split())
class GuardError(ValueError):
    def __init__(self,code):
        self.code=code if code in CODES else 'UNCLASSIFIED'
        super().__init__(self.code)
def check(condition,code):
    if not condition:raise GuardError(code)
def field(obj,key,code):
    if not isinstance(obj,dict) or key not in obj:raise GuardError(code)
    return obj[key]
def safe_url(url,initial=False):
    check(isinstance(url,str),'URL_TYPE')
    try:u=urllib.parse.urlsplit(url)
    except ValueError:raise GuardError('URL_TYPE') from None
    check(u.scheme=='https','URL_PROTOCOL')
    check(u.hostname in HOSTS,'URL_HOST')
    check(not u.username and not u.password,'URL_CREDENTIALS')
    try:port=u.port
    except ValueError:raise GuardError('URL_PORT') from None
    check(port in (None,443),'URL_PORT')
    check(not u.fragment,'URL_FRAGMENT')
    if initial:
        check(u.hostname=='expo.dev','URL_INITIAL_HOST')
        check(re.fullmatch(r'/artifacts/eas/[A-Za-z0-9_-]+\.aab',u.path) is not None,'URL_INITIAL_PATH')
        check(not u.query,'URL_INITIAL_QUERY')
    return url
def artifact(data):
    check(isinstance(data,dict),'METADATA_SHAPE')
    check(field(data,'id','BUILD_ID')==BUILD_ID,'BUILD_ID')
    app=field(data,'app','METADATA_SHAPE')
    check(field(app,'id','PROJECT_ID')==PROJECT,'PROJECT_ID')
    check(field(app,'slug','PROJECT_SLUG')=='afroeat','PROJECT_SLUG')
    check(field(field(app,'ownerAccount','PROJECT_OWNER'),'name','PROJECT_OWNER')=='bk-entreprises-organization','PROJECT_OWNER')
    expected={'platform':('ANDROID','PLATFORM'),'status':('FINISHED','STATUS'),'distribution':('STORE','DISTRIBUTION'),'gitCommitHash':(COMMIT,'COMMIT'),'buildProfile':('production','PROFILE'),'appVersion':('1.0.0','APP_VERSION'),'appIdentifier':('com.bkentreprise.afroeat','APP_IDENTIFIER')}
    for key,(value,code) in expected.items():check(field(data,key,code)==value,code)
    check(str(field(data,'appBuildVersion','BUILD_VERSION'))=='11','BUILD_VERSION')
    return safe_url(field(field(data,'artifacts','ARTIFACT_SHAPE'),'buildUrl','ARTIFACT_SHAPE'),initial=True)
class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        try:safe_url(newurl)
        except GuardError as e:
            reason='REDIRECT_'+e.code.removeprefix('URL_')
            raise GuardError(reason if reason in CODES else 'REDIRECT_POLICY') from None
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def read_metadata(path):
    try:raw=path.read_text()
    except OSError:raise GuardError('METADATA_FILE') from None
    except UnicodeError:raise GuardError('METADATA_JSON') from None
    try:return json.loads(raw)
    except (json.JSONDecodeError,UnicodeError):raise GuardError('METADATA_JSON') from None
def download(path,out):
    check(not os.environ.get('EXPO_TOKEN'),'TOKEN_PRESENT')
    url=artifact(read_metadata(path))
    print('PASS: exact EAS metadata identity verified; no URL or private values logged',flush=True)
    opener=urllib.request.build_opener(Redirect())
    tmp=out.with_suffix('.partial')
    h=hashlib.sha256();size=0
    created=False
    try:
        try:
            with opener.open(url,timeout=60) as r:
                safe_url(r.geturl())
                with tmp.open('xb') as f:
                    created=True
                    while chunk:=r.read(1<<20):
                        size+=len(chunk)
                        check(size<=SIZE,'SIZE_LIMIT')
                        h.update(chunk);f.write(chunk)
        except urllib.error.HTTPError as e:
            raise GuardError('HTTP_DENIED' if e.code in (401,403) else 'HTTP_NOT_FOUND' if e.code==404 else 'HTTP_RATE_LIMIT' if e.code==429 else 'HTTP_OTHER') from None
        except urllib.error.URLError as e:
            raise GuardError('NETWORK_TIMEOUT' if isinstance(e.reason,(TimeoutError,socket.timeout)) else 'NETWORK_OTHER') from None
        except (TimeoutError,socket.timeout):raise GuardError('NETWORK_TIMEOUT') from None
        except OSError:raise GuardError('LOCAL_IO') from None
        check(size==SIZE,'SIZE_MISMATCH')
        check(h.hexdigest()==SHA,'SHA_MISMATCH')
        try:tmp.replace(out)
        except OSError:raise GuardError('LOCAL_IO') from None
    finally:
        if created:tmp.unlink(missing_ok=True)
    print('PASS: exact EAS finished Android release identity and AAB SHA256/size verified')
if __name__=='__main__':
    try:download(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]))
    except GuardError as e:
        print('EAS_ARTIFACT_QA_REASON='+e.code,file=sys.stderr);sys.exit(1)
    except Exception:
        print('EAS_ARTIFACT_QA_REASON=UNCLASSIFIED',file=sys.stderr);sys.exit(1)
