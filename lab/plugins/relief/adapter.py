"""Read a flat 8-bit raw RGB PSD and its matching layer manifest, offline."""
import argparse
import base64
import json
import os
from pathlib import Path
import re
import struct
import sys
import tempfile
import zlib

HERE = Path(__file__).resolve().parent


def png(width, height, pixels):
    def chunk(kind, data):
        return struct.pack(">I",len(data))+kind+data+struct.pack(">I",zlib.crc32(kind+data))
    stride = width * 4
    raw = b"".join(b"\0"+pixels[i:i+stride] for i in range(0,len(pixels),stride))
    header = struct.pack(">IIBBBBB",width,height,8,6,0,0,0)
    return b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",header)+chunk(b"IDAT",zlib.compress(raw,3))+chunk(b"IEND",b"")


def layers(data, spec):
    """Read records first. Pixel planes follow in the same order as the records."""
    pos = 0

    def take(size):
        nonlocal pos
        if size<0 or size>len(data)-pos:
            raise ValueError("Truncated PSD")
        pos += size
        return data[pos-size:pos]

    def unpack(fmt):
        return struct.unpack(">"+fmt,take(struct.calcsize(">"+fmt)))

    magic,version,channels,h,w,bits,mode = unpack("4sH6xHIIHH")
    if (magic,version,bits,mode)!=(b"8BPS",1,8,3) or channels<3:
        raise ValueError("Expected an 8-bit RGB PSD")
    if spec["canvas"] != [w,h] or min(w,h)<1 or max(w,h)>16384:
        raise ValueError("Check PSD and manifest canvas sizes")
    for _ in range(2):
        take(unpack("I")[0])
    section,info,count = unpack("IIh")
    if not (0<info<=section and 0<abs(count)==len(spec["layers"])<=256):
        raise ValueError("Check PSD and manifest layer counts")
    records = []
    for meta in spec["layers"]:
        top,left,bottom,right,n = unpack("iiiiH")
        if [left,top,right,bottom]!=meta["bbox_xyxy"] or right<=left or bottom<=top or n>16:
            raise ValueError("Manifest order or bounds do not match the PSD")
        planes = [unpack("hI") for _ in range(n)]
        sig,blend,opacity,extra = unpack("4s4sB3xI")
        if (sig,blend,opacity)!=(b"8BIM",b"norm",255):
            raise ValueError("Bake blend modes and layer opacity before importing")
        take(extra)
        records.append((meta,right-left,bottom-top,planes))
    for meta,width,height,planes in records:
        size = width*height
        if size>32_000_000:
            raise ValueError("Layer exceeds 32 megapixels")
        rgba = bytearray(size*4)
        rgba[3::4] = b"\xff"*size
        for channel,span in planes:
            if unpack("H")[0]!=0 or span!=size+2:
                raise ValueError("Use the uncompressed PSD exported by the Easy pipeline")
            values = take(size)
            if channel in (-1,0,1,2):
                rgba[channel%4::4] = values
        if not {0,1,2}.issubset({c for c,_ in planes}):
            raise ValueError("RGB channel missing")
        yield meta,width,height,rgba


def load_scene(folder,tag=None):
    if (folder/"p1").is_dir():
        folder = folder/"p1"
    if tag is None:
        found = list(folder.glob("layers_manifest_*.json"))
        if len(found)!=1:
            raise ValueError("Select a task or p1 directory with one layers_manifest_*.json, or specify --tag")
        tag = found[0].stem[len("layers_manifest_"):]
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}",tag):
        raise ValueError("Invalid tag")
    spec = json.loads((folder/("layers_manifest_"+tag+".json")).read_text(encoding="utf-8-sig"))
    source = folder/(tag+".psd")
    if source.stat().st_size > 512*1024*1024:
        raise ValueError("PSD exceeds 512 MiB")
    parts = []
    masks = {}
    for meta,w,h,pixels in layers(source.read_bytes(),spec):
        role = meta["role"]
        if not isinstance(role,str) or not role:
            raise ValueError("Invalid layer role")
        if not meta.get("visible_default",True) and not role.startswith("eye_closed"):
            continue
        box = meta["bbox_xyxy"]
        if role.startswith("eye_white"):
            masks[meta["name"]] = (box,pixels[3::4])
        if meta.get("clip_to") in masks:
            (l,t,r,b),alpha = masks[meta["clip_to"]]
            for i in range(w*h):
                x,y = box[0]+i%w,box[1]+i//w
                a = alpha[(y-t)*(r-l)+x-l] if l<=x<r and t<=y<b else 0
                pixels[4*i+3] = pixels[4*i+3]*a//255
        parts.append(dict(role=role,box=box,png=base64.b64encode(png(w,h,pixels)).decode("ascii")))
    if not any(p["role"]=="face_base" for p in parts):
        raise ValueError("The manifest must contain a face_base layer")
    return dict(tag=tag,canvas=spec["canvas"],layers=parts)


MESSAGES = {
    "Truncated PSD":"PSD 数据不完整。",
    "Expected an 8-bit RGB PSD":"请选择 8 位 RGB PSD。",
    "Check PSD and manifest canvas sizes":"请检查 PSD 和图层清单的画布尺寸。",
    "Check PSD and manifest layer counts":"请检查 PSD 和清单中的图层数。",
    "Manifest order or bounds do not match the PSD":"图层清单的顺序或边界与 PSD 不一致。",
    "Bake blend modes and layer opacity before importing":"请先将混合模式和图层不透明度烘焙到像素中。",
    "Layer exceeds 32 megapixels":"单层超过 3200 万像素。",
    "Use the uncompressed PSD exported by the Easy pipeline":"请使用 Easy 流程导出的未压缩 PSD。",
    "RGB channel missing":"缺少 RGB 通道。",
    "Select a task or p1 directory with one layers_manifest_*.json, or specify --tag":"请选择包含一份图层清单的任务或 p1 目录，也可用 --tag 指定角色。",
    "Invalid tag":"角色 ID 无效。",
    "PSD exceeds 512 MiB":"PSD 超过 512 MiB。",
    "The manifest must contain a face_base layer":"清单必须包含 face_base 脸部图层。",
    "Invalid layer role":"无效的图层角色。"
}


def main():
    parser = argparse.ArgumentParser(description="See Through Studio · WebGL relief")
    parser.add_argument("action",choices=["status","preview"])
    parser.add_argument("folder",type=Path)
    parser.add_argument("--tag")
    args = parser.parse_args()
    scene = load_scene(args.folder.resolve(strict=True),args.tag)
    result = dict(tag=scene["tag"],canvas=scene["canvas"],parts=len(scene["layers"]))
    if args.action=="preview":
        path = Path(os.environ.get("LAYER_MOTION_OUTPUT",HERE.parents[1]/"output"))/"preview"/"relief"/"index.html"
        path.parent.mkdir(parents=True,exist_ok=True)
        payload = json.dumps(scene,ensure_ascii=True,separators=(",",":"),allow_nan=False).replace("<",r"\u003c")
        html = (HERE/"stage.html").read_text(encoding="utf8")
        html = html.replace("/*stage*/","\n".join((HERE/file).read_text(encoding="utf8") for file in ("glb.js","stage.js")))
        html = html.replace("/*scene*/null",payload).replace("__LANG__",os.getenv("SEE_THROUGH_LANG","") if os.getenv("SEE_THROUGH_LANG") in ("zh","en") else "")
        with tempfile.NamedTemporaryFile(mode="w",encoding="utf8",dir=path.parent,delete=False) as stream:
            stream.write(html)
        Path(stream.name).replace(path)
        result["preview"] = str(path)
    print(json.dumps(result,ensure_ascii=False))


if __name__=="__main__":
    try:
        main()
    except (OSError,ValueError,KeyError,TypeError,struct.error) as exc:
        if os.environ.get("SEE_THROUGH_LANG")=="zh":
            sys.exit("3D 浮雕 · "+MESSAGES.get(str(exc),str(exc)))
        sys.exit("3D Relief · "+str(exc))
