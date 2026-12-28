"""Read-only ELF and AndroidManifest validation for exact release AAB."""
import pathlib, sys, struct, zipfile, re
import xml.etree.ElementTree as ET
NAMESPACE='{http://schemas.android.com/apk/res/android}'
def elf_loads(data):
    if len(data)<64 or data[:4]!=b'\x7fELF' or data[4]!=2 or data[5] not in (1,2):
        raise ValueError('Expected ELF64')
    order='<' if data[5]==1 else '>'
    phoff=struct.unpack_from(order+'Q', data,32)[0]
    phentsize, phnum=struct.unpack_from(order+'HH',data,54)
    if phentsize<56 or not phnum or phoff+phentsize*phnum>len(data):raise ValueError('Invalid program headers')
    loads=[]
    for i in range(phnum):
        typ,flags,offset,vaddr,paddr,filesz,memsz,align=struct.unpack_from(order+'IIQQQQQQ',data,phoff+i*phentsize)
        if typ==1:
            if align<16384 or align & (align-1) or (offset-vaddr)%16384 or offset+filesz>len(data) or filesz>memsz:
                raise ValueError('PT_LOAD violates 16KiB alignment or extent')
            loads.append(align)
    if not loads:raise ValueError('No PT_LOAD')
    return loads
def manifest(path):
    root=ET.parse(path).getroot()
    sdk=root.find('uses-sdk')
    assert root.attrib['package']=='com.bkentreprise.afroeat'
    assert root.attrib[NAMESPACE+'versionCode']=='11'
    assert int(sdk.attrib[NAMESPACE+'targetSdkVersion'])>=36
    print('PASS: exact package, versionCode 11, target API '+sdk.attrib[NAMESPACE+'targetSdkVersion'])
def archive(path):
    with zipfile.ZipFile(path) as z:
        assert len(z.namelist())==len(set(z.namelist())), 'Duplicate ZIP path'
        assert z.testzip() is None
        found=set(); count=0
        for n in z.namelist():
            m=re.fullmatch(r'[^/]+/lib/(arm64-v8a|x86_64)/[^/]+\.so',n)
            if m:
                try:elf_loads(z.read(n))
                except ValueError as ex:raise ValueError(n+': '+str(ex))
                found.add(m.group(1));count+=1
        assert found=={'arm64-v8a','x86_64'}, 'Expected both 64-bit ABI sets'
        print(f'PASS: {count} ELF64 libraries, every PT_LOAD >= 16KiB for both ABI sets')
if __name__=='__main__':
    manifest(sys.argv[2]);archive(sys.argv[1])
