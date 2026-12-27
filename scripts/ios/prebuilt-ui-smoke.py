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


def journal(resultdir,message):
    evidence=resultdir/"evidence"
    evidence.mkdir(exist_ok=True)
    with (evidence/"qa-journal.txt").open("a",encoding="utf-8") as f:
        f.write(message+"\n")
    print(message,flush=True)


def verify_process(udid,pid,resultdir):
    output=sim(udid,"spawn","launchctl","list",timeout=20)
    labels=[]
    for line in output.splitlines():
        fields=line.split(None,2)
        if len(fields)==3 and re.fullmatch(r"UIKitApplication:"+re.escape(BUNDLE)+r"(?:\[[^\]]+\])+",fields[2]):
            labels.append(fields[0])
    if labels != [str(pid)]:
        journal(resultdir,"BLOCKED: installed application PID not confirmed")
        raise RuntimeError("Expected cold-launch application process not present")
    journal(resultdir,f"Process PID {pid} confirmed by launchctl (not a UI pass)")


def ocr(screenshot,timeout):
    proc=subprocess.run(["swift",str(SCRIPT),str(screenshot)],capture_output=True,text=True,timeout=timeout)
    if proc.returncode:
        error="; ".join(x[:150].replace("::",": :") for x in proc.stderr.splitlines()[-3:]
                        if not re.search(r"(?i)(secret|token|password|credential|authorization|api[_-]?key|https?://)",x))
        raise RuntimeError("Vision OCR helper failed; no visual assertion possible: "+error)
    rows=json.loads(proc.stdout)
    if not isinstance(rows,list) or any(not isinstance(row,str) for row in rows):
        raise RuntimeError("Invalid Vision OCR output")
    return rows


def wait_ui(udid,resultdir,phase,pid,label,limit=150,attempts=3):
    # The first screenshot may be slow on a fresh Intel simulator. Retry only
    # bounded screenshot/OCR timeouts or not-yet-visible expected UI, and
    # verify the same launched process is still present after each timeout.
    deadline=time.monotonic()+limit
    evidence=resultdir/"evidence"
    evidence.mkdir(exist_ok=True)
    partial=resultdir/"capture.partial.png"
    reason="not verified"
    for attempt in range(1,attempts+1):
        remaining=deadline-time.monotonic()
        if remaining<=0:break
        partial.unlink(missing_ok=True)
        screenshot=evidence/f"{label}-attempt{attempt}.png"
        # Never read a stale capture from a previous attempt or previous phase.
        screenshot.unlink(missing_ok=True)
        try:
            sim(udid,"io","screenshot",str(partial),timeout=max(1,min(60,remaining)))
            if not partial.is_file() or partial.stat().st_size < 24:
                raise RuntimeError("No valid new simulator capture")
            with partial.open("rb") as f:
                if f.read(8)!=b"\x89PNG\r\n\x1a\n":
                    raise RuntimeError("Invalid simulator PNG")
            partial.replace(screenshot)
            journal(resultdir,f"{label}: captured attempt {attempt} (not a UI pass)")
            remaining=deadline-time.monotonic()
            if remaining<=0:break
            rows=ocr(screenshot,max(1,min(35,remaining)))
        except subprocess.TimeoutExpired:
            partial.unlink(missing_ok=True)
            reason="screenshot/OCR timeout"
            journal(resultdir,f"{label}: attempt {attempt} timed out; no visual assertion")
            verify_process(udid,pid,resultdir)
            if time.monotonic()<deadline and attempt<attempts:time.sleep(4)
            continue
        ok,reason=evaluate(rows,phase)
        if reason=="system-open-url-confirmation":
            journal(resultdir,"BLOCKED: exact iOS system Open in AfroEat confirmation detected; no tap performed")
            raise RuntimeError("Deep-link UI not verified")
        if ok:
            verify_process(udid,pid,resultdir)
            journal(resultdir,f"PASS: {label} UI on real native screenshot (Vision OCR)")
            return
        journal(resultdir,f"{label}: attempt {attempt} expected UI not verified")
        if time.monotonic()<deadline and attempt<attempts:time.sleep(4)
    partial.unlink(missing_ok=True)
    journal(resultdir,f"FAIL: {label} native screenshot expected {phase} UI not verified: {reason}")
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
        journal(resultdir,f"simctl actual cold-launch {index+1}/2 PID {pids[-1]} (not a UI pass)")
        # Let freshly booted simulator graphics settle before first screenshot.
        time.sleep(10)
        verify_process(udid,pids[-1],resultdir)
        wait_ui(udid,resultdir,"role",pids[-1],f"role-{index+1}")
        journal(resultdir,f"PASS: cold launch {index+1}/2 with actual process PID {pids[-1]}")
    sim(udid,"openurl","afroeat://cart")
    wait_ui(udid,resultdir,"cart",pids[-1],"cart")
    sim(udid,"openurl","afroeat://explore?q=poulet%20mafe")
    wait_ui(udid,resultdir,"explore",pids[-1],"explore")
    journal(resultdir,"PASS: iOS native screenshot navigation, two cold starts, empty cart, Explore query")


if __name__=="__main__":
    run(sys.argv[1],pathlib.Path(sys.argv[2]))
