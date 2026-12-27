"""Verify and extract only the exact EAS V9 simulator artifact."""
import hashlib
import pathlib
import plistlib
import struct
import sys
import tarfile

SHA = "f84eb87e55e35f48d65af31ae80bdeb7d3c10ccfad155d953b6c4f2226f71575"
ROOT = "Afroeat.app"
archive, destination = map(pathlib.Path, sys.argv[1:])
assert archive.stat().st_size == 58516507
with archive.open("rb") as f:
    assert hashlib.file_digest(f, "sha256").hexdigest() == SHA
with tarfile.open(archive) as t:
    members = t.getmembers()
    assert len(members) == 1230
    assert sum(m.size for m in members) < 400*1024*1024
    names=set()
    for m in members:
        p=pathlib.PurePosixPath(m.name)
        assert not p.is_absolute() and p.parts[0]==ROOT and ".." not in p.parts
        assert str(p) not in names and (m.isreg() or m.isdir())
        names.add(str(p))
    assert ROOT+"/main.jsbundle" in names
    info=plistlib.load(t.extractfile(ROOT+"/Info.plist"))
    assert info["CFBundleIdentifier"]=="com.bkentreprise.afroeat"
    assert info["CFBundleExecutable"]=="Afroeat"
    assert info["CFBundleSupportedPlatforms"]==["iPhoneSimulator"]
    assert info["DTPlatformName"]=="iphonesimulator" and info["MinimumOSVersion"]=="16.4"
    exe=t.extractfile(ROOT+"/Afroeat")
    assert struct.unpack(">II",exe.read(8))==(0xCAFEBABE,2)
    assert {struct.unpack(">II",exe.read(20)[:8])[0] for _ in range(2)}=={0x01000007,0x0100000C}
    destination.mkdir(parents=True,exist_ok=False)
    t.extractall(destination,filter="data")
print("PASS: exact V9 EAS archive, safe extraction, bundle, simulator and both CPU slices")
