"""Smoke test on a fresh, explicitly scoped emulator; no login/cart writes."""
import argparse
import re
import subprocess
import time
import xml.etree.ElementTree as ET

PACKAGE = "com.bkentreprise.afroeat"
# Verified from the compiled APK's binary AndroidManifest.xml, not a guess.
COMPONENT = PACKAGE + "/.MainActivity"
LAUNCHER_INTENT = ("-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER")
VIEW_INTENT = ("-a", "android.intent.action.VIEW", "-c", "android.intent.category.BROWSABLE")
SERIAL = "emulator-5554"
ROLE = [
    {"Choose an area", "Choisir un espace"},
    {"Log in or sign up in the area that matches your activity.",
     "Connecte-toi ou inscris-toi dans le bloc qui correspond à ton activité."}
]
CART = [
    {"My cart", "Mon panier"},
    {"Your cart is empty", "Ton panier est vide"}
]
QUERY = "poulet mafe"


def verify_ui(xml, phase):
    root = ET.fromstring(xml)
    nodes = [node.attrib for node in root.iter("node") if node.get("package") == PACKAGE]
    labels = {value for a in nodes for value in (a.get("text"), a.get("content-desc")) if value}
    if phase in ("role", "cart"):
        return all(bool(group & labels) for group in (ROLE if phase == "role" else CART))
    if phase == "explore":
        return any(a.get("class") == "android.widget.EditText" and a.get("text") == QUERY for a in nodes)
    raise ValueError("Unrecognized QA phase")


def adb(*args, timeout=25, check=True):
    result = subprocess.run(["adb", "-s", SERIAL, *args], timeout=timeout,
                            text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            check=False)
    if check and result.returncode:
        # Expose limited, explicitly relevant emulator errors; never print a UI
        # hierarchy, arbitrary device data, environment or credential values.
        markers = ("Error", "Exception", "Failure", "Permission Denial", "Status:",
                   "Activity class", "unable to resolve", "No activity found")
        safe = []
        for line in result.stdout.splitlines():
            if args[:3] == ("shell", "am", "start") or any(marker.lower() in line.lower() for marker in markers):
                if re.search(r"(?i)(secret|token|password|authorization|api[_-]?key|credential|https?://)", line):
                    continue
                safe.append(" ".join(line.split()).replace("::", ": :")[:240])
        detail = "; ".join(safe[-5:]) or "no diagnostic text in allowed categories"
        raise subprocess.SubprocessError(f"ADB exit {result.returncode}: {detail}")
    return result.stdout


def wait_ui(phase, seconds=90):
    until = time.monotonic() + seconds
    while time.monotonic() < until:
        try:
            # Use a private file in this disposable emulator, not an arbitrary attached device.
            adb("shell", "uiautomator", "dump", "/sdcard/afroeat-qa-ui.xml", timeout=15)
            raw = adb("shell", "cat", "/sdcard/afroeat-qa-ui.xml", timeout=10)
            if verify_ui(raw, phase):
                print(f"PASS: {phase} native UI exact expected elements", flush=True)
                return
        except (ET.ParseError, subprocess.SubprocessError):
            pass
        time.sleep(2)
    raise RuntimeError(f"Native UI not verified: {phase}")


def ensure_emulator():
    devices = subprocess.run(["adb", "devices"], check=True, text=True, capture_output=True, timeout=15).stdout.splitlines()[1:]
    devices = [line.split() for line in devices if line.strip()]
    if devices != [[SERIAL, "device"]]:
        raise RuntimeError("Expected only the isolated emulator")
    if adb("shell", "getprop", "ro.kernel.qemu").strip() != "1":
        raise RuntimeError("Refusing non-emulator device")


def resolve(*intent):
    # Package manager query uses the launcher filter (MAIN+LAUNCHER) without
    # requiring CATEGORY_DEFAULT. Accept only our known, exported activity.
    output = adb("shell", "cmd", "package", "resolve-activity", "--brief", "--query-flags", "0",
                 *intent, "-p", PACKAGE)
    endpoints = [line.strip() for line in output.splitlines()
                 if line.strip() in (COMPONENT, PACKAGE + "/" + PACKAGE + ".MainActivity")]
    if len(endpoints) != 1:
        raise RuntimeError("Expected exact installed AfroEat activity from PackageManager")
    print("PASS: PackageManager resolved exact MainActivity", flush=True)
    return COMPONENT


def start(*args):
    output = adb("shell", "am", "start", "-W", *args, timeout=45)
    if "Status: ok" not in output or "Error" in output:
        raise RuntimeError("Android activity start not verified")


def launch():
    # Android startActivity resolves implicit intents with MATCH_DEFAULT_ONLY.
    # A legitimate launcher filter has MAIN + LAUNCHER, not DEFAULT; the actual
    # launcher opens the resolved component explicitly.
    component = resolve(*LAUNCHER_INTENT)
    start(*LAUNCHER_INTENT, "-n", component)


def open_link(url):
    intent = (*VIEW_INTENT, "-d", url)
    # Keep the real implicit link dispatch, but detect mismatch before start.
    resolve(*intent)
    start(*intent, "-p", PACKAGE)


def run(apk):
    ensure_emulator()
    if PACKAGE in adb("shell", "pm", "list", "packages", PACKAGE):
        raise RuntimeError("App unexpectedly already present")
    if "Success" not in adb("install", apk, timeout=120).splitlines():
        raise RuntimeError("APK not installed")
    if not adb("shell", "pm", "path", PACKAGE).strip().startswith("package:"):
        raise RuntimeError("Installed package path not verified")
    print("PASS: APK installed; package path verified", flush=True)
    for i in range(2):
        adb("shell", "am", "force-stop", PACKAGE)
        if adb("shell", "pidof", PACKAGE, check=False).strip():
            raise RuntimeError("App did not terminate")
        launch()
        wait_ui("role")
        print(f"PASS: cold start {i+1}/2")
    open_link("afroeat://cart")
    wait_ui("cart")
    open_link("afroeat://explore?q=poulet%20mafe")
    wait_ui("explore")
    print("PASS: Android real navigation 2 cold starts, empty cart, Explore query", flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("apk")
    args = p.parse_args()
    run(args.apk)
