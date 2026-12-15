import io
import pathlib
import sys
import unittest
import zipfile
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"studio/converters"))
from pcb import convert,geometry,package
from shapely import Point

HEADER="%FSLAX24Y24*%\n%MOMM*%\n%ADD10C,1.000*%\nD10*\n"
def rectangle(x,y,r,t):
    return "".join("X%06dY%06dD%02d*\n"%(a*10000,b*10000,cmd) for a,b,cmd in [(x,y,2),(r,y,1),(r,t,1),(x,t,1),(x,y,1)])
def fixture(extra=None):
    files={"b.gko":HEADER+rectangle(0,0,30,20)+rectangle(14,7,18,9)+"M02*\n",
           "b.gtl":HEADER+"X030000Y050000D03*\nX240000Y130000D03*\nM02*\n",
           "b.gbl":HEADER+"X030000Y050000D03*\nM02*\n",
           "b.drl":"M48\nMETRIC,TZ\nT01C0.50\n%\nT01\nX3.0Y5.0\nM30\n"}
    files.update(extra or {})
    out=io.BytesIO()
    with zipfile.ZipFile(out,"w") as z:
        for k,v in files.items():z.writestr(k,v)
    return out.getvalue()
class PCB(unittest.TestCase):
    def test_alignment(self):
        raw=fixture()
        shapes=geometry(package(raw,{}))
        for face in ["copper-top","copper-bottom"]:
            self.assertFalse(shapes[face].covers(Point(3,5)))
            self.assertTrue(shapes[face].covers(Point(3.4,5)))
        self.assertFalse(shapes["outline"].covers(Point(16,8)))
        self.assertTrue(shapes["copper-top"].covers(Point(24,13)))
        self.assertFalse(shapes["copper-bottom"].covers(Point(24,13)))
        model,meta=convert(raw,{"thickness":1.6})
        self.assertEqual(model[:4],b"glTF")
        self.assertEqual(meta["thicknessMm"],1.6)
    def test_reject(self):
        for invalid in [{"../extra.txt":"x"},{"unknown.gbr":"x"},{"b.gko":HEADER+"X000000Y000000D02*X100000Y100000D01*M02*"}]:
            with self.assertRaises(Exception):convert(fixture(invalid),{"thickness":1.6})
if __name__=="__main__":
    unittest.main()
