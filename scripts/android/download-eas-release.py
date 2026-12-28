"""Fetch only the expected finished EAS artifact. Never log URL/JSON/token."""
import json, pathlib, hashlib, urllib.request, urllib.parse, sys, re, os
BUILD_ID='f696eff5-9bee-4154-ab6a-d46416b895af'
PROJECT='e2648096-d74c-4732-96e0-ce31af47e9f8'
COMMIT='c658583c3de16e03009c7ac6df7b0a2b472e71b3'
SHA='60095cf1b6d1e04c30d1175ee065c4261a9a4e1ce39bffacfe3d4a70f61bfcf0'
SIZE=96800952
HOSTS={'expo.dev','wf-artifacts.eascdn.net'}
def safe_url(url,initial=False):
    u=urllib.parse.urlsplit(url)
    if u.scheme!='https' or u.hostname not in HOSTS or u.username or u.password or u.port not in (None,443) or u.fragment:raise ValueError('URL not allowed')
    if initial and (u.hostname!='expo.dev' or not re.fullmatch(r'/artifacts/eas/[A-Za-z0-9_-]+\.aab',u.path) or u.query):raise ValueError('Unexpected artifact path')
    return url
def artifact(data):
    assert data['id']==BUILD_ID and data['app']['id']==PROJECT
    assert data['app']['slug']=='afroeat' and data['app']['ownerAccount']['name']=='bk-entreprises-organization'
    assert data['platform']=='ANDROID' and data['status']=='FINISHED' and data['distribution']=='STORE'
    assert data['gitCommitHash']==COMMIT and data['buildProfile']=='production'
    assert data['appVersion']=='1.0.0' and str(data['appBuildVersion'])=='11'
    assert data['appIdentifier']=='com.bkentreprise.afroeat'
    return safe_url(data['artifacts']['buildUrl'],initial=True)
class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        safe_url(newurl)
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def download(path,out):
    if os.environ.get('EXPO_TOKEN'):raise RuntimeError('Token must not be available during artifact retrieval')
    url=artifact(json.loads(path.read_text()))
    opener=urllib.request.build_opener(Redirect())
    tmp=out.with_suffix('.partial')
    h=hashlib.sha256();size=0
    try:
        with opener.open(url,timeout=60) as r,tmp.open('xb') as f:
            safe_url(r.geturl())
            while chunk:=r.read(1<<20):
                size+=len(chunk)
                if size>SIZE:raise ValueError('Unexpected size')
                h.update(chunk);f.write(chunk)
        if size!=SIZE or h.hexdigest()!=SHA:raise ValueError('Unexpected AAB fingerprint')
        tmp.replace(out)
    finally:tmp.unlink(missing_ok=True)
    print('PASS: exact EAS finished Android release identity and AAB SHA256/size verified')
if __name__=='__main__':
    try:download(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]))
    except Exception:
        print('FAIL: metadata or artifact authentication/integrity check failed; no URL or private details logged',file=sys.stderr)
        sys.exit(1)
