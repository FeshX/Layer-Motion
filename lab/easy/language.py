"""The desktop preference is local. A parent process can override it for CLI jobs."""
import json
import locale
import os
from pathlib import Path

CHOICES = ("system","zh","en")
HERE = Path(__file__).resolve().parent
CONFIG = HERE.parent/"language.local.json"
EN = json.loads((HERE/"en.json").read_text(encoding="utf8"))


def system_language():
    if os.name=="nt":
        import ctypes
        return "zh" if ctypes.windll.kernel32.GetUserDefaultUILanguage() & 1023 == 4 else "en"
    return "zh" if (locale.getlocale()[0] or "").lower().startswith("zh") else "en"


def initial():
    mode = os.environ.get("SEE_THROUGH_LANG")
    if mode in CHOICES:
        return mode
    try:
        mode = json.loads(CONFIG.read_text(encoding="utf-8-sig"))["language"]
    except (OSError,ValueError,KeyError,TypeError):
        return "system"
    return mode if mode in CHOICES else "system"


def resolve(mode):
    return system_language() if mode=="system" else mode


def select(mode):
    global choice,code
    if mode not in CHOICES:
        raise ValueError("Unknown language")
    CONFIG.write_text(json.dumps({"language":mode})+"\n",encoding="utf8")
    choice,code=mode,resolve(mode)


def tr(message):
    return EN.get(message,message) if code=="en" else message


choice=initial()
code=resolve(choice)
