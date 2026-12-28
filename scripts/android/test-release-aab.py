import importlib.util, pathlib, struct, unittest
from unittest import mock
def module(file,name):
 s=importlib.util.spec_from_file_location(name,pathlib.Path(__file__).with_name(file));m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
a=module('check_native_aab.py','a');g=module('guest-release-smoke.py','g')
def elf(align=16384,vaddr=0,offset=0):
 b=bytearray(128);b[:6]=b'\x7fELF\x02\x01'
 struct.pack_into('<Q',b,32,64);struct.pack_into('<HH',b,54,56,1)
 struct.pack_into('<IIQQQQQQ',b,64,1,5,offset,vaddr,0,1,1,align)
 return b
class Test(unittest.TestCase):
 def test_valid(self):self.assertEqual(a.elf_loads(elf()),[16384])
 def test_4k_refused(self):
  with self.assertRaises(ValueError):a.elf_loads(elf(4096))
 def test_modulus_refused(self):
  with self.assertRaises(ValueError):a.elf_loads(elf(vaddr=4096))
 def test_truncation_refused(self):
  with self.assertRaises(ValueError):a.elf_loads(elf()[:100])
 def test_radius(self):
  self.assertTrue(g.radius({'content-desc':'Search within 20 km'},20))
  self.assertFalse(g.radius({'content-desc':'Search within 10 km'},20))
 def test_osaveurs_label(self):
  self.assertTrue(g.open_osaveurs({'content-desc':'Ouvrir O’Saveurs d’Afrique'}))
  self.assertFalse(g.open_osaveurs({'content-desc':'Ouvrir autre restaurant'}))
 def test_ambiguous_refused(self):
  with self.assertRaises(RuntimeError):g.choose([{'text':'a'},{'text':'a'}],lambda n:n['text']=='a')
 def test_guard_rejects_truthy_missing(self):
  for value in [True,None,'false']:
   ctx=mock.MagicMock();ctx.__enter__.return_value=ctx
   with mock.patch.object(g.urllib.request,'urlopen',return_value=ctx),mock.patch.object(g.json,'load',return_value={'marketplaceCommerceEnabled':value}):
    with self.assertRaises(RuntimeError):g.closed()
if __name__=='__main__':unittest.main()
