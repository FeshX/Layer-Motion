"""Small synthetic PSD records for the offline preview and GLB workflow."""
from pathlib import Path
import json
import os
import struct
import sys
import tempfile
import unittest
from unittest import mock

import adapter


def fixture(role="face_base", compression=0):
    def pack(fmt,*v):
        return struct.pack(">"+fmt,*v)
    planes = b"".join(pack("hI",i,6) for i in (-1,0,1,2))
    record = (pack("iiiiH",0,0,2,2,4)+planes+
              pack("4s4sB3xI",b"8BIM",b"norm",255,0))
    pixels = b"".join(pack("H",compression)+bytes([v])*4 for v in (255,30,65,130))
    layer = pack("h",1)+record+pixels
    header = pack("4sH6xHIIHH",b"8BPS",1,4,2,2,8,3)
    data = header+pack("IIII",0,0,len(layer)+4,len(layer))+layer
    spec = {"canvas":[2,2],"layers":[{"bbox_xyxy":[0,0,2,2],"role":role}]}
    return data,spec


class ReliefTests(unittest.TestCase):
    def test_planar_rgba(self):
        part,w,h,data = next(adapter.layers(*fixture()))
        self.assertEqual((w,h),(2,2))
        self.assertEqual(data,bytes([30,65,130,255])*4)
        self.assertTrue(adapter.png(w,h,data).startswith(b"\x89PNG"))

    def test_reject_bad_bounds_compression_and_short_files(self):
        data,spec = fixture()
        with self.assertRaises(ValueError):
            list(adapter.layers(data[:-1],spec))
        with self.assertRaises(ValueError):
            list(adapter.layers(*fixture(compression=1)))
        spec["layers"][0]["bbox_xyxy"][0] = -1
        with self.assertRaises(ValueError):
            list(adapter.layers(data,spec))

    def test_self_contained_html(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp)/"p1"
            folder.mkdir()
            data,spec=fixture()
            (folder/"a.psd").write_bytes(data)
            (folder/"layers_manifest_a.json").write_text(json.dumps(spec))
            with mock.patch.dict(os.environ,{"LAYER_MOTION_OUTPUT":tmp,"SEE_THROUGH_LANG":"en"}), \
                 mock.patch.object(sys,"argv",["adapter.py","preview",tmp]),mock.patch("builtins.print"):
                adapter.main()
            text=(Path(tmp)/"preview"/"relief"/"index.html").read_text(encoding="utf8")
            self.assertIn('preferred="en"',text)
            self.assertIn('function saveModel',text)
            self.assertNotIn('/*scene*/null',text)
            self.assertNotIn('<script src=',text)
            self.assertNotIn(tmp,text)

    def test_no_path_escape(self):
        with self.assertRaises(ValueError):
            adapter.load_scene(Path("."),"../outside")


if __name__=="__main__":
    unittest.main()
