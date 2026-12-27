"""Actual installed simulator app navigation checked through screenshot OCR."""
import json
import pathlib
import re
import subprocess
import sys
import time
import unicodedata

BUNDLE="com.bkentreprise.afroeat"
SCRIPT=pathlib.Path(__file__).with_name("ocr-snapshot.swift")


def normalized(text):
    text=unicodedata.normalize("NFKD",text.casefold())
    return " ".join(re.sub(r"[^a-z0-9]+"," ","".join(c for c in text if not unicodedata.combining(c))).split())


def evaluate(rows,phase):
    text=normalized(" ".join(rows))
    has=lambda *p:any(normalized(x) in text for x in p)
    if has("Open in Afroeat","Ouvrir dans Afroeat") and has("Cancel","Annuler"):
        return False,"system-open-url-confirmation"
    if phase=="role":
        return has("Choose an area","Choisir un espace") and has("Log in or sign up","Connecte-toi ou inscris-toi"),"role"
    if phase=="cart":
        return has("My cart","Mon panier") and has("Your cart is empty","Ton panier est vide"),"cart"
    if phase=="explore":
        return has("Explore AFROEAT","Explorer AFROEAT") and has("poulet mafe"),"explore"
    raise ValueError("Unknown phase")


def sim(udid,*args,timeout=40):
    result=subprocess.run(["xcrun","simctl",args[0],udid,*args[1:]],text=True,
                          stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=timeout)
    if result.returncode:
        safe=[x[:220].replace("::",": :") for x in result.stdout.splitlines()
              if re.search(r"(?i)(error|failed|unable|not found)",x)
              and not re.search(r"(?i)(secret|token|password|credential|authorization|api[_-]?key|https?://)",x)]
        raise RuntimeError(f"simctl {args[0]} exit {result.returncode}: {'; '.join(safe[-5:])}")
    return result.stdout


def wait_ui(udid,resultdir,phase,limit=75):
    until=time.monotonic()+limit
    screenshot=resultdir/(phase+".png")
    reason="not verified"
    while time.monotonic()<until:
        sim(udid,"io","screenshot",str(screenshot),timeout=15)
        proc=subprocess.run(["swift",str(SCRIPT),str(screenshot)],capture_output=True,text=True,timeout=30)
        if proc.returncode:
            raise RuntimeError("Vision OCR helper failed; no visual assertion possible")
        ok,reason=evaluate(json.loads(proc.stdout),phase)
        if ok:
            print(f"PASS: {phase} UI on real native screenshot (Vision OCR)",flush=True)
            return
        if reason=="system-open-url-confirmation":
            print("BLOCKED: exact iOS system Open in AfroEat confirmation detected; no tap performed",flush=True)
            raise RuntimeError("Deep-link UI not verified")
        time.sleep(2)
    raise RuntimeError(f"Native screenshot expected {phase} UI not verified: {reason}")


def run(udid,resultdir):
    assert re.fullmatch(r"[A-Fa-f0-9-]{36}",udid)
    pids=[]
    for index in range(2):
        if index: sim(udid,"terminate",BUNDLE)
        result=sim(udid,"launch",BUNDLE)
        match=re.search(r"^"+re.escape(BUNDLE)+r":\s*(\d+)\s*$",result,re.M)
        if not match: raise RuntimeError("Actual simctl PID not verified")
        pids.append(int(match.group(1)))
        if len(set(pids))!=len(pids): raise RuntimeError("Distinct cold processes not established")
        wait_ui(udid,resultdir,"role")
        print(f"PASS: cold launch {index+1}/2 with actual process PID {pids[-1]}",flush=True)
    sim(udid,"openurl","afroeat://cart")
    wait_ui(udid,resultdir,"cart")
    sim(udid,"openurl","afroeat://explore?q=poulet%20mafe")
    wait_ui(udid,resultdir,"explore")
    print("PASS: iOS native screenshot navigation, two cold starts, empty cart, Explore query",flush=True)


if __name__=="__main__":
    run(sys.argv[1],pathlib.Path(sys.argv[2]))
