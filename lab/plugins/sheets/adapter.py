"""A standalone, standard-library plugin for local image review."""
import argparse
from html import escape
import json
import os
from pathlib import Path
import sys
import tempfile


def images(folder):
    for path in sorted(folder.iterdir(),key=lambda p:p.name.casefold()):
        if path.suffix.lower() not in {".png",".jpg",".jpeg",".webp"}:
            continue
        if path.is_symlink() or not path.is_file() or path.resolve().parent != folder:
            continue
        yield path


def render(files, title, note, destination):
    if not files:
        raise ValueError("No PNG, JPEG or WebP images in this folder." if os.getenv("SEE_THROUGH_LANG")=="en" else "此目录没有可查看的 PNG、JPEG 或 WebP。请直接选择图片所在文件夹。")
    figures = []
    for path in files:
        url = escape(path.as_uri(),quote=True)
        name = escape(path.name)
        figures.append(f'<figure><figcaption>{name}</figcaption><a href="{url}">'
                       f'<img src="{url}" loading="lazy" alt="{name}"></a></figure>')
    language = os.environ.get("SEE_THROUGH_LANG","")
    page = """<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>See Through Studio · 图片审查</title>
<style>
*{box-sizing:border-box}body{max-width:1440px;margin:auto;padding:4vw;background:#0d1622;color:#edf4ff;font:16px/1.7 system-ui}
header{color:#83e2de;letter-spacing:2px;font-size:14px}p{color:#ffce89}h1{margin:.4em 0;overflow-wrap:anywhere}
input,button{font:inherit;border:1px solid #435469;border-radius:8px;background:#1d3044;color:white;padding:6px 10px}
nav{display:flex;gap:12px;flex-wrap:wrap;align-items:center}button{cursor:pointer}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr));gap:22px}
figure{padding:1em 0;border-top:1px solid #334355;margin:22px 0 0;min-width:0}
a{display:block;background-color:#253648;border-radius:12px}
img{width:100%;max-height:72vh;object-fit:contain;display:block}
figcaption{margin-bottom:10px;overflow-wrap:anywhere}main.check a{background:repeating-conic-gradient(#afb6c2 0 25%,#ebecf1 0 50%) 0/24px 24px}
main.large{display:block}main.large img{max-height:none}
</style><header>SEE THROUGH STUDIO　 /　<span id="name"></span>　<button id="language">English</button></header>"""
    page += f"""<h1>{escape(title)}</h1><p id="note">{escape(note)}</p>
<nav><input type="search" placeholder="按文件名查找" aria-label="查找">
<button id="bg">切换底色</button><button id="size">切换单列</button>
<span id="count" data-size="{len(files)}"></span></nav><main>{''.join(figures)}</main>"""
    page += '<script>const preferred='+json.dumps(language if language in ("zh","en") else "")+';</script>'
    page += """<script>
const main=document.querySelector('main');
let zh=(new URLSearchParams(location.search).get("lang")||preferred||navigator.language).startsWith('zh');
const by=id=>document.getElementById(id);
const note=by("note").textContent;
function localize(){
  document.documentElement.lang=zh?'zh-CN':'en';
  by('name').textContent=zh?'图片审查':'Image review';
  document.title='See Through Studio · '+by('name').textContent;
  by('language').textContent=zh?'English':'中文';
  by('bg').textContent=zh?'切换底色':'Background';
  by('size').textContent=zh?'切换单列':'Single column';
  const field=document.querySelector('input');
  field.placeholder=zh?'按文件名查找':'Filter by filename';
  field.setAttribute('aria-label',field.placeholder);
  const n=by('count').dataset.size;
  by('count').textContent=zh?'共 '+n+' 张图，点击查看原始尺寸':n+' images · Open at original size';
  if(note==='本页直接引用原图。请保留原目录。')
    by('note').textContent=zh?note:'This page links to local files. Keep the source directory in place.';
  if(note.startsWith('静态审查图')||note.startsWith('Review images ·'))
    by('note').textContent=zh?'静态审查图 · 仍需在 VTube Studio 中实机检查':'Review images · Still requires testing in VTube Studio';
}
by("language").onclick=()=>{zh=!zh;localize()};
localize();
document.querySelector('#bg').onclick=()=>main.classList.toggle('check');
document.querySelector('#size').onclick=()=>main.classList.toggle('large');
document.querySelector('input').oninput=e=>{
  for (const card of main.children)
    card.hidden=!card.textContent.toLowerCase().includes(e.target.value.toLowerCase());
};
</script></html>"""
    destination.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w",encoding="utf-8",dir=destination.parent,delete=False) as out:
        out.write(page)
    Path(out.name).replace(destination)


def main():
    parser = argparse.ArgumentParser(description="本地图片审查 · 不扫描下级目录")
    parser.add_argument("action",choices=["status","preview"])
    parser.add_argument("folder",type=Path)
    parser.add_argument("--title")
    parser.add_argument("--note",default="本页直接引用原图。请保留原目录。")
    args = parser.parse_args()
    folder = args.folder.resolve(strict=True)
    files = list(images(folder))
    state = dict(folder=str(folder),images=len(files))
    if args.action=="preview":
        root = Path(os.environ.get("LAYER_MOTION_OUTPUT",Path(__file__).resolve().parents[2]/"output"))
        out = root/"preview"/"sheets"/"index.html"
        render(files,args.title or folder.name,args.note,out)
        state["preview"] = str(out)
    print(json.dumps(state,ensure_ascii=False))


if __name__=="__main__":
    try:
        main()
    except (OSError,ValueError) as exc:
        print(f"图片审查 · {exc}",file=sys.stderr)
        sys.exit(1)
