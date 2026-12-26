"""Local EasyVtuberLive2D adapter. The portable runtime stays outside git."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
EN = (json.loads((HERE/"en.json").read_text(encoding="utf8"))
      if os.environ.get("SEE_THROUGH_LANG")=="en" else {})


def tr(message):
    return EN.get(message,message)


LAB = HERE.parents[1]
ROOT = LAB.parent
BUNDLE = ROOT / "third_party_local" / "EasyVtuberLive2D-portable"
CONFIG = LAB / "easy.local.json"
ARCHIVE_HASH = "ee3a2e45a2765419ae32a68c079e869371b3d074f4ae982527b8c25786b01e4d"
MANIFEST_HASH = "b1ff9d167e3b71c48650faa7c9aeb893fbbbb36f84abbebef809a93f17dc6bad"
TAG = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}")


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as stream:
        for buf in iter(lambda: stream.read(1024*1024), b""):
            h.update(buf)
    return h.hexdigest()


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def save(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2)+"\n", encoding="utf8")


def verify(folder):
    sums = folder / "SHA256SUMS.txt"
    if sha(sums) != MANIFEST_HASH:
        raise ValueError(tr("未知便携包版本。请检查来源和文件清单。"))
    checked, missing = 0, []
    for line in sums.read_text(encoding="utf-8-sig").splitlines():
        digest, rel = line.split("  ", 1)
        f = (folder/rel).resolve()
        if not f.is_relative_to(folder.resolve()):
            raise ValueError(tr("无效清单路径"))
        if rel == "README.md" and not f.exists():
            missing.append(rel)
            continue
        if sha(f) != digest:
            raise ValueError(tr("校验失败 ") + rel)
        checked += 1
    return dict(checked=checked, missing_docs=missing)


def install_portable(args):
    # Windows 11 ships bsdtar with 7z support. Only extract the exact pinned
    # archive into a fresh directory. Never source env.ps1 or run setup hooks.
    if sha(args.archive) != ARCHIVE_HASH:
        raise ValueError(tr("便携包 SHA-256 不匹配，请使用已验证版本。"))
    if not BUNDLE.exists():
        BUNDLE.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=BUNDLE.parent) as tmp:
            subprocess.run(["tar", "-xf", str(args.archive.resolve()), "-C", tmp], check=True)
            staging = Path(tmp)/BUNDLE.name
            verify(staging)
            staging.rename(BUNDLE)
    return verify(BUNDLE)


def settings():
    return read(CONFIG) if CONFIG.is_file() else {}


def find_scripts(root):
    for scripts in (root/"skill"/"easyvtuber-live2d"/"scripts",root/"scripts",root):
        if (scripts/"workflow.py").is_file():
            return scripts
    raise ValueError(tr("找不到 workflow.py。请用 setup --home 指定工具根目录或 scripts 目录。"))


def setup(args):
    local = settings()
    if args.archive:
        report = install_portable(args)
        local["home"] = str(BUNDLE)
    else:
        if args.home:
            local["home"] = str(args.home.expanduser().resolve(strict=True))
        home = Path(local.get("home",os.environ.get("EASYVTS_HOME", BUNDLE)))
        report = {"scripts":str(find_scripts(home))}
        if home == BUNDLE:
            report.update(verify(home))
    if args.python:
        exe = args.python.expanduser().resolve()
        subprocess.run([str(exe), "-c", "import cv2,numpy,scipy,PIL"], check=True)
        local["python"] = str(exe)
    save(CONFIG,local)
    print(json.dumps(report, ensure_ascii=False))


def python_exe():
    return os.environ.get("EASY_PYTHON") or settings().get("python") or sys.executable


def runtime():
    root = Path(os.environ.get("EASYVTS_HOME", settings().get("home", BUNDLE))).expanduser().resolve()
    scripts = find_scripts(root)
    env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8",
               PYTHONDONTWRITEBYTECODE="1", PYTHONUNBUFFERED="1", TORCH_FORCE_WEIGHTS_ONLY_LOAD="1")
    env.setdefault("THA4_ROOT", str(root/"deps"/"tha4"))
    env.setdefault("CUBISM_CORE", str(root/"deps"/"cubism"/"live2dcubismcore.min.js"))
    # Conservative Windows defaults. Native libraries may still fail, so
    # preserve diagnostics and never retry a job or an external call silently.
    if os.name == "nt":
        env.setdefault("PYTHONFAULTHANDLER", "1")
        for key in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "OPENCV_FOR_THREADS_NUM"):
            env.setdefault(key, "1")
    return scripts, env


def run(script, *argv, manual=None):
    scripts, env = runtime()
    cmd = [python_exe(), str(scripts/(script+".py")), *map(str, argv)]
    result = subprocess.run(cmd, env=env, stderr=subprocess.PIPE if manual else None)
    errors = (result.stderr or b"").decode("utf8", errors="replace")
    if result.returncode and manual and "Manual backend active:" in errors:
        pending = [str(t) for t in sorted(manual.rglob("*.manual_task.json"))
                   if not Path(read(t)["expected_output_png"]).is_file()]
        if pending:
            print(json.dumps(dict(status="needs_images", tasks=pending),ensure_ascii=False))
            raise SystemExit(3)
    if errors:
        print(errors, end="", file=sys.stderr)
    if result.returncode in (3221225477,-1073741819):
        raise ValueError(script+tr(" 的原生库发生访问冲突 (0xC0000005)。请检查计算环境，"
                         "重新运行 doctor --test。重建时用 --build 指定新目录。"))
    result.check_returncode()


def validate_tag(tag):
    if not isinstance(tag, str) or not TAG.fullmatch(tag):
        raise ValueError(tr("角色 ID 仅使用英文字母、数字、下划线和连字符。"))
    return tag


def source(job, tag):
    folder = job/"p1"
    return folder/(tag+".psd"), folder/("layers_manifest_"+tag+".json")


def fingerprints(job, tag):
    psd, manifest = source(job, tag)
    return dict(psd=sha(psd), manifest=sha(manifest))


def update_profile(job, tag):
    profile = job/"fit.json"
    if not profile.exists():
        run("workflow","fit-profile",job/"p1",tag,profile)
        return
    if read(profile).get("source_sha256") == fingerprints(job, tag):
        return
    with tempfile.TemporaryDirectory(dir=job) as tmp:
        new = Path(tmp)/"fit.json"
        run("workflow","fit-profile",job/"p1",tag,new)
        backup = job/("fit-"+sha(profile)+".json")
        if not backup.exists():
            backup.write_bytes(profile.read_bytes())
        new.replace(profile)


def refine(psd, manifest, original, job, tag):
    stage = (read(manifest).get("meta") or {}).get("edge_stage")
    if stage:
        # An already polished PSD must never be processed a second time.
        # Bring its original edge evidence along and rerun QC against the
        # supplied original, without trusting a previous pass flag.
        evidence = psd.parent/"edges"
        report = evidence/"report.json"
        composite = psd.with_name(psd.stem+"_closed_mouth_composite.png")
        if not report.is_file() or not composite.is_file():
            raise ValueError(tr("此 PSD 已精修，请保留同目录的 edges 报告和合成图，或导入 raw 下的原始分层。"))
        edge = read(report)
        if (not edge.get("roundtrip") or edge.get("psd_sha256") != sha(psd)
                or any(edge.get(k) != stage.get(k) for k in ("raw_psd_sha256","raw_manifest_sha256"))):
            raise ValueError(tr("精修报告与分层不匹配，请从 raw 原始分层重新导入。"))
        dest = job/"p1"
        (dest/"edges").mkdir(parents=True)
        out_psd,out_manifest = source(job,tag)
        shutil.copyfile(psd,out_psd)
        shutil.copyfile(manifest,out_manifest)
        shutil.copyfile(composite,dest/(tag+"_closed_mouth_composite.png"))
        for file in [report, *evidence.glob("*_ab.png")]:
            shutil.copyfile(file,dest/"edges"/file.name)
        run("p1_qc_gate","--psd",out_psd,"--manifest",out_manifest,
            "--orig",original,"--out-dir",dest/"qc")
    else:
        run("p15_edges", "--psd", psd, "--manifest", manifest, "--orig", original,
            "--out-dir", job/"p1", "--tag", tag)
    update_profile(job,tag)


def normalize(image, dst):
    # Retain existing alpha on RGBA artwork. P0 white/green matte expects RGB.
    from PIL import Image, ImageOps
    with Image.open(image) as im:
        raw = ImageOps.exif_transpose(im).convert("RGBA")
        if raw.getchannel("A").getextrema()[0] < 255:
            dst.parent.mkdir(parents=True, exist_ok=True)
            raw.save(dst)
            return True
    return False


def local_program(value):
    path = Path(value).expanduser()
    if not path.is_absolute() or path.suffix != ".py" or not path.is_file():
        raise ValueError(tr("本机扩展须指向绝对路径的 Python 文件"))
    return path.resolve()


def select_guide(digest, name):
    if name == "off":
        return None
    guides = settings().get("guides", {})
    for key,item in guides.items():
        if item["sha256"] == digest and name in ("auto",key):
            return validate_tag(key),local_program(item["file"])
    if name != "auto":
        raise ValueError(tr("本机标注不匹配此图，请检查文件或选择 --guide off"))
    return None


def guided(args):
    job = args.job
    guide = None
    if args.action == "image":
        digest = sha(args.image)
        guide = select_guide(digest,args.guide)
        if guide and not args.tag:
            args.tag = guide[0]
    tag = args.tag = args.tag or "avatar"
    if job.exists():
        raise ValueError(tr("请选择新的任务目录，原任务未改动。"))
    runtime()
    job.mkdir(parents=True)
    if args.action == "psd":
        refine(args.psd.resolve(),args.manifest.resolve(),args.original.resolve(),job,tag)
        return
    src = args.image.resolve()
    meta = dict(input_sha256=digest, route=guide[0] if guide else "image", tag=tag, tier=args.tier)
    save(job/"source.json",meta)
    p0 = job/"p0"/"art.png"
    if not guide:
        _, env = runtime()
        subprocess.run([python_exe(),str(Path(__file__).resolve()),"_matte",str(src),str(p0)],env=env,check=True)
        return
    run("p0_matte_defringe","--input",src,"--out",p0,"--preview",p0.with_name("matte_preview.png"),"--mode","white")
    raw = job/"raw"
    scripts, env = runtime()
    env["PYTHONPATH"] = str(scripts)
    subprocess.run([python_exe(),str(guide[1]),src,p0,raw,tag],env=env,check=True)
    refine(raw/(tag+".psd"), raw/("layers_manifest_"+tag+".json"),raw/"original.png",job,tag)


def split_stage(args):
    job, tag = args.job, args.tag
    meta = read(job/"source.json")
    if meta["route"] != "image" or tag != meta["tag"]:
        raise ValueError(tr("请选择通用图片任务，保持同一角色 ID。"))
    work, p0 = job/"p1"/"work", job/"p0"/"art.png"
    if args.action == "ownership":
        run("review_plan",work,args.plan.resolve())
        return
    tier = meta["tier"]
    options = ["--backend",args.backend,"--input",p0,"--tier",tier,
               "--short-edge","3328" if tier=="fullbody" else "4096"]
    if args.model:
        options += ["--model", args.model]
    if args.backend in ("openai","gemini") and not args.model:
        raise ValueError(tr("请显式传入 --model。"))
    wait = job if args.backend == "manual" else None
    if args.action == "plan":
        if args.color_id:
            options += ["--color-id-image",args.color_id.resolve()]
        run("p1_parse_color_id",*options,"--work-dir",work,manual=wait)
    else:
        if args.action == "bangs":
            options += ["--stop-after","wave1a"]
        elif not (work/"w1_hair_m0_review.png").is_file():
            raise ValueError(tr("请先运行 bangs 并检查前发总成。"))
        if args.only:
            options += ["--only", *args.only]
        run("p1_pipeline",*options,"--out-dir",job/"p1","--tag",tag,manual=wait)
        if args.action == "layers":
            update_profile(job,tag)


def compile_model(args):
    job,tag = args.job,args.tag
    psd, _ = source(job,tag)
    digest = sha(psd)
    if digest != args.reviewed_psd.lower():
        raise ValueError(tr("复核的 PSD 摘要与当前文件不符。"))
    if not 0 < args.gpu_fraction <= 1:
        raise ValueError(tr("--gpu-fraction 必须大于 0 且不超过 1"))
    if (job/args.build).exists():
        raise ValueError(tr("构建目录已存在，请用 --build 指定新目录。"))
    options = ["--profile",args.profile or job/"fit.json","--reviewed-psd",digest,
               "--gpu-fraction",args.gpu_fraction,"--transbrow",args.transbrow]
    if args.rig:
        options += ["--rig",args.rig.resolve()]
    run("workflow","build",job/"p1",tag,job/args.build,*options)


def preview(job, build, tag, variant, static=False):
    out = Path(os.environ.get("LAYER_MOTION_OUTPUT", LAB/"output"))/"preview"/"easy"/"index.html"
    program = settings().get("preview_script")
    if program and not static:
        old = out.stat().st_mtime_ns if out.is_file() else None
        _,env = runtime()
        out.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([python_exe(),str(local_program(program)),job,build/"p3"/("model_"+tag),tag,out],
                       env=env,check=True)
        if not out.is_file() or old==out.stat().st_mtime_ns:
            raise ValueError(tr("预览扩展没有写入新的 HTML"))
    else:
        warnings = variant.get("soft_blocking") or []
        note = tr("请复核 · ") + "、".join(map(str,warnings)) if warnings else tr("静态审查图 · 仍需在 VTube Studio 中实机检查")
        # Use the bundled contact sheet plugin in a fresh process. Publish the
        # result under the Easy output path without changing the active gallery.
        out.parent.mkdir(parents=True,exist_ok=True)
        with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
            env = dict(os.environ,LAYER_MOTION_OUTPUT=tmp,LAYER_MOTION_PLUGIN="sheets")
            subprocess.run([sys.executable,HERE.parent/"sheets"/"adapter.py","preview",
                            build/"review"/tag,"--title",tag,"--note",note],
                           env=env,stdout=subprocess.DEVNULL,check=True)
            (Path(tmp)/"preview"/"sheets"/"index.html").replace(out)
    return out


def main():
    p = argparse.ArgumentParser(description="See Through Studio · EasyVtuberLive2D")
    sub = p.add_subparsers(dest="action",required=True)
    ins = sub.add_parser("setup",help=tr("验证并接入本地便携包"))
    location = ins.add_mutually_exclusive_group()
    location.add_argument("archive",type=Path,nargs="?")
    location.add_argument("--home",type=Path,help=tr("自备 Easy 目录或含 workflow.py 的 scripts 目录"))
    ins.add_argument("--python",type=Path)
    sub.add_parser("doctor", help=tr("运行环境检查")).add_argument("--test", action="store_true")
    for name in ("image","plan","ownership","bangs","layers","psd","build","pack","preview","status"):
        s = sub.add_parser(name)
        s.add_argument("job",type=Path)
        s.add_argument("--tag",type=validate_tag)
        if name == "image":
            s.add_argument("image",type=Path)
            s.add_argument("--guide",default="auto",type=validate_tag,help=tr("auto / off / 本机标注 ID"))
            s.add_argument("--tier",choices=["head","fullbody"],default="fullbody")
        if name == "ownership":
            s.add_argument("plan",type=Path)
        if name in ("plan","bangs","layers"):
            s.add_argument("--backend",choices=["manual","cohub","openai","gemini","command"],default="manual")
            s.add_argument("--model")
            if name == "plan":
                s.add_argument("--color-id",type=Path)
            else:
                s.add_argument("--only",nargs="+")
        if name == "psd":
            for k in ("psd","manifest","original"):
                s.add_argument(k,type=Path)
        if name in ("build","preview","pack","status"):
            s.add_argument("--build",default="build",type=validate_tag)
        if name == "build":
            s.add_argument("--reviewed-psd",required=True)
            s.add_argument("--profile",type=Path)
            s.add_argument("--gpu-fraction",type=float,default=.43)
            s.add_argument("--transbrow",choices=["auto","yes","no"],default="no")
            s.add_argument("--rig",type=Path)
        if name == "preview":
            s.add_argument("--static",action="store_true",help=tr("只看审查图，跳过预览扩展"))
        if name == "pack":
            s.add_argument("--reviewed",action="store_true",required=True)
    if len(sys.argv)>1 and sys.argv[1]=="_matte":
        src,dst = map(Path,sys.argv[2:])
        if not normalize(src,dst):
            run("p0_matte_defringe","--input",src,"--out",dst,"--preview",dst.with_name("matte_preview.png"))
        return
    args = p.parse_args()
    if args.action == "setup":
        return setup(args)
    if args.action == "doctor":
        run("env_doctor","--target","full_moc3","--tier","fullbody")
        if args.test:
            run("self_test")
            run("test_v9")
        return
    job = args.job = args.job.resolve()
    if not args.tag and args.action not in ("image","psd"):
        args.tag = validate_tag(read(job/"source.json")["tag"]) if (job/"source.json").is_file() else "avatar"
    tag = args.tag
    preview_path = None
    result = job/getattr(args,"build","build")/"result.json"
    if args.action in ("preview","pack"):
        if not result.is_file():
            raise ValueError(tr("还没有构建报告，请等待蒸馏和模型检查完成。"))
        report = read(result)
        if report["source_sha256"] != fingerprints(job,tag) or tag not in report["variants"]:
            raise ValueError(tr("模型与当前分层不符，请选择匹配的版本或重新构建。"))
        variant = report["variants"][tag]
        if not isinstance(variant.get("hard_failures"),list) or variant["hard_failures"]:
            raise ValueError(tr("模型存在硬错误或报告不完整，请检查 result.json。"))
        if args.action == "pack" and (variant.get("soft_blocking") != [] or variant.get("vts_sim_passed") is not True
                or variant.get("audit_failures") != [] or variant.get("extended_failures") != []
                or (variant.get("gate_bypass") or {}).get("bypassed")):
            raise ValueError(tr("模型尚未通过全部审查，请核对 result.json。"))
    if args.action in ("psd","image"):
        guided(args)
        tag = args.tag
        if args.action == "psd":
            save(job/"source.json",dict(route="psd",tag=tag,input_sha256=sha(args.psd)))
    elif args.action in ("plan","ownership","bangs","layers"):
        split_stage(args)
    elif args.action == "build":
        compile_model(args)
    elif args.action == "preview":
        preview_path = preview(job,job/args.build,tag,report["variants"][tag],args.static)
    elif args.action == "pack":
        build = job/args.build
        target = job/"release" if args.build == "build" else build/"release"
        if (target/(tag+"_VTS.zip")).exists():
            raise ValueError(tr("已有同名模型包，请保留原版本并另建构建目录。"))
        run("package_vts","--model-dir",build/"p3"/("model_"+tag),
            "--audit",build/"review"/tag/"audit.json","--reviewed","--out",target)
    psd, manifest = source(job,tag)
    if not job.is_dir():
        raise ValueError(tr("任务目录不存在。"))
    state = dict(job=str(job),tag=tag)
    if preview_path:
        state["preview"] = str(preview_path)
    if psd.is_file() and manifest.is_file():
        state.update(psd=str(psd),psd_sha256=sha(psd),layers=len(read(manifest)["layers"]))
    if result.is_file():
        state.update(variants=read(result)["variants"])
    print(json.dumps(state,ensure_ascii=False))


if __name__=="__main__":
    try:
        main()
    except (OSError,KeyError,TypeError,ValueError,subprocess.CalledProcessError) as e:
        print(f"EasyVtuberLive2D · {e}",file=sys.stderr)
        sys.exit(1)
