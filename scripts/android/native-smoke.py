"""Smoke test on a fresh, explicitly scoped emulator; no login/cart writes."""
import argparse
import subprocess
import time
import xml.etree.ElementTree as ET

PACKAGE = "com.bkentreprise.afroeat"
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
    return subprocess.run(["adb", "-s", SERIAL, *args], timeout=timeout,
                          text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, check=check).stdout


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


def start(*args):
    output = adb("shell", "am", "start", "-W", *args, timeout=45)
    if "Status: ok" not in output or "Error" in output:
        raise RuntimeError("Android activity start not verified")


def run(apk):
    ensure_emulator()
    if PACKAGE in adb("shell", "pm", "list", "packages", PACKAGE):
        raise RuntimeError("App unexpectedly already present")
    if "Success" not in adb("install", apk, timeout=120):
        raise RuntimeError("APK not installed")
    for i in range(2):
        adb("shell", "am", "force-stop", PACKAGE)
        if adb("shell", "pidof", PACKAGE, check=False).strip():
            raise RuntimeError("App did not terminate")
        start("-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER", "-p", PACKAGE)
        wait_ui("role")
        print(f"PASS: cold start {i+1}/2")
    start("-a", "android.intent.action.VIEW", "-d", "afroeat://cart", "-p", PACKAGE)
    wait_ui("cart")
    start("-a", "android.intent.action.VIEW", "-d", "afroeat://explore?q=poulet%20mafe", "-p", PACKAGE)
    wait_ui("explore")
    print("PASS: Android real navigation 2 cold starts, empty cart, Explore query", flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("apk")
    args = p.parse_args()
    run(args.apk)
