"""Exact public guest journey; no account, order, payment or cart mutation."""
import importlib.util, pathlib, re, time, subprocess, json, urllib.request
import xml.etree.ElementTree as ET
spec=importlib.util.spec_from_file_location("existing",pathlib.Path(__file__).with_name("native-smoke.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
API='https://afroeat-api-staging.vercel.app/api/restaurants/commerce-status'
def closed():
    with urllib.request.urlopen(API,timeout=25) as r: payload=json.load(r)
    if payload.get('marketplaceCommerceEnabled') is not False:raise RuntimeError('Commerce guard closed-state not confirmed')
def hierarchy():
    m.adb("shell","uiautomator","dump","/sdcard/afroeat-qa-ui.xml",timeout=20)
    root=ET.fromstring(m.adb("shell","cat","/sdcard/afroeat-qa-ui.xml"))
    return [n.attrib for n in root.iter("node") if n.get("package")==m.PACKAGE]
def labels(n):return {n.get('text',''),n.get('content-desc','')}
def has(n,*values):return bool(labels(n)&set(values))
def choose(nodes,predicate):
    candidates=[n for n in nodes if predicate(n)]
    if len(candidates)>1:raise RuntimeError('Ambiguous UI element')
    return candidates[0] if candidates else None
def wait(predicate,seconds=100):
    deadline=time.monotonic()+seconds
    while time.monotonic()<deadline:
        try:
            result=predicate(hierarchy())
            if result:return result
        except (ET.ParseError,subprocess.SubprocessError):pass
        time.sleep(2)
    raise RuntimeError('Guest UI assertion not reached')
def tap(n):
    bounds=re.fullmatch(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]',n.get('bounds',''))
    if not bounds:raise RuntimeError('No valid UI bounds')
    x1,y1,x2,y2=map(int,bounds.groups())
    if x2<=x1 or y2<=y1:raise RuntimeError('Empty UI bounds')
    m.adb('shell','input','tap',str((x1+x2)//2),str((y1+y2)//2))
def radius(n,value):
    return has(n,f'Search within {value} km',f'Rechercher dans un rayon de {value} km')
def open_osaveurs(n):
    return any(re.fullmatch(r'(?:Open|Ouvrir) O[’\x27]?\s?Saveurs d[’\x27]?Afrique',x,re.I) for x in labels(n))
def run(apk):
    closed();m.ensure_emulator()
    if m.PACKAGE in m.adb('shell','pm','list','packages',m.PACKAGE):raise RuntimeError('Already installed')
    if 'Success' not in m.adb('install',apk,timeout=120).splitlines():raise RuntimeError('Install failed')
    assert m.adb('shell','pm','path',m.PACKAGE).startswith('package:')
    # Explicitly target only known app, never sign in.
    for i in range(2):
        m.adb('shell','am','force-stop',m.PACKAGE)
        if m.adb('shell','pidof',m.PACKAGE,check=False).strip():raise RuntimeError('Not cold')
        m.launch();m.wait_ui('role')
        print(f'PASS: cold start {i+1}/2')
    closed()
    tap(wait(lambda ns:choose(ns,lambda n:has(n,'Explore without an account','Explorer sans compte'))))
    wait(lambda ns:any(has(n,'Explore AFROEAT','Explorer AFROEAT') for n in ns))
    print('PASS: public guest Explore')
    tap(wait(lambda ns:choose(ns,lambda n:radius(n,20))))
    wait(lambda ns:any(radius(n,20) and n.get('selected')=='true' for n in ns))
    print('PASS: radius 20km selected in native accessibility tree')
    # Search by exact text field; no authenticated flow.
    field=wait(lambda ns:choose(ns,lambda n:n.get('class')=='android.widget.EditText' and has(n,'Search a dish, restaurant or cuisine...','Rechercher un plat, un restaurant ou une cuisine...')))
    tap(field);m.adb('shell','input','text','saveurs')
    wait(lambda ns:any(n.get('class')=='android.widget.EditText' and n.get('text')=='saveurs' for n in ns))
    m.adb('shell','input','keyevent','KEYCODE_BACK')
    closed();tap(wait(lambda ns:choose(ns,open_osaveurs)))
    wait(lambda ns:any(has(n,'Menu') for n in ns) and any(has(n,'Search this menu','Rechercher dans le menu') for n in ns))
    print('PASS: public O’Saveurs menu UI (no order)')
    closed()
    print('PASS: read-only native guest journey; no login, cart or transaction')
if __name__=='__main__':
    import sys;run(sys.argv[1])
