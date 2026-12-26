"""Layer Motion plugin host. Reading a manifest never imports plugin code."""
from __future__ import annotations

import argparse
from dataclasses import dataclass
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

import language
from language import tr

HERE = Path(__file__).resolve().parent
LAB = HERE.parent
DEFAULT_CONFIG = LAB / "plugins.local.json"
BUILTINS = tuple(LAB/"plugins"/key/"plugin.json" for key in ("easy","sheets","relief"))


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def save(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2)+"\n", encoding="utf8")


def sha(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for buf in iter(lambda: stream.read(1024*1024), b""):
            h.update(buf)
    return h.hexdigest()


def validate_tag(tag):
    if not isinstance(tag, str) or not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}",tag):
        raise ValueError(tr("无效的任务或插件标识符"))
    return tag


@dataclass(frozen=True)
class Plugin:
    id: str
    name: str
    entry: Path
    actions: tuple[str, ...]
    input: str

    @classmethod
    def load(cls, manifest):
        manifest = manifest.resolve(strict=True)
        data = read(manifest)
        if not isinstance(data,dict) or type(data.get("api")) is not int or data["api"] != 1:
            raise ValueError(tr("不支持的插件协议 · ")+str(manifest))
        key = validate_tag(data["id"])
        name = data["name"]
        actions = data["actions"]
        if (not isinstance(name,str) or not name.strip() or not isinstance(actions,list)
                or not actions or len({validate_tag(a) for a in actions}) != len(actions)):
            raise ValueError(tr("无效的插件说明 · ")+str(key))
        if {"help","plugins"}.intersection(actions):
            raise ValueError(tr("清单占用了宿主命令 · ")+str(key))
        rel = Path(data["entry"])
        entry = (manifest.parent/rel).resolve()
        if (rel.is_absolute() or rel.drive or ".." in rel.parts or not entry.is_relative_to(manifest.parent)
                or entry.suffix != ".py" or not entry.is_file()):
            raise ValueError(tr("入口须为插件目录内的 Python 文件 · ")+str(key))
        kind = data.get("input","job")
        if kind not in ("directory","job"):
            raise ValueError(tr("无效的插件输入方式 · ")+str(key))
        return cls(key,name,entry,tuple(actions),kind)

    def describe(self):
        return dict(id=self.id,name=tr(self.name),actions=self.actions,input=self.input,api=1)

    def invoke(self, args):
        if args and args[0] not in (*self.actions,"-h","--help"):
            raise ValueError(self.id+tr(" 不支持操作 ")+args[0])
        env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8",
                   SEE_THROUGH_LANG=language.code, LAYER_MOTION_OUTPUT=str(LAB/"output"), LAYER_MOTION_PLUGIN=self.id)
        return subprocess.run([sys.executable,str(self.entry),*(args or ["--help"])],env=env).returncode


def discover(config=None):
    if config is None:
        config = Path(os.environ.get("LAYER_MOTION_PLUGINS", DEFAULT_CONFIG)).expanduser()
    if not config.is_absolute():
        raise ValueError(tr("请指定绝对路径的插件配置"))
    cfg = {} if config == DEFAULT_CONFIG and not config.exists() else read(config)
    if not isinstance(cfg,dict) or not isinstance(cfg.get("manifests",[]),list):
        raise ValueError(tr("无效的插件配置"))
    manifests = list(BUILTINS)
    for path in cfg.get("manifests",[]):
        path = Path(path).expanduser()
        if not path.is_absolute():
            raise ValueError(tr("外接插件清单须使用绝对路径"))
        manifests.append(path)
    plugins = {}
    for manifest in manifests:
        plugin = Plugin.load(manifest)
        if plugin.id.casefold() in {key.casefold() for key in plugins}:
            raise ValueError(tr("重复插件 ID · ")+plugin.id)
        plugins[plugin.id] = plugin
    default = validate_tag(cfg.get("default","easy"))
    if default not in plugins:
        raise ValueError(tr("默认插件不存在 · ")+str(default))
    return plugins,default


def main(argv=None):
    parser = argparse.ArgumentParser(description=tr("See Through Studio · 本机插件"),
        epilog=tr("用 plugins 列出能力，用 --plugin easy help 查看制作命令。"))
    parser.add_argument("--plugin",help=tr("选择本地插件 ID"))
    parser.add_argument("args",nargs=argparse.REMAINDER,metavar=tr("操作与参数"))
    opts = parser.parse_args(argv)
    plugins,default = discover()
    if opts.args == ["plugins"] or (not opts.args and not opts.plugin):
        print(json.dumps(dict(default=default,plugins=[p.describe() for p in plugins.values()]),ensure_ascii=False))
        return 0
    key = opts.plugin or default
    if key not in plugins:
        raise ValueError(tr("未注册插件 · ")+str(key))
    return plugins[key].invoke([] if opts.args == ["help"] else opts.args)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, KeyError, TypeError) as e:
        print("See Through Studio · "+str(e),file=sys.stderr)
        sys.exit(1)
