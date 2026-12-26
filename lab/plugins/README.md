# 本机插件接口 v1

[桌面和命令行](../easy/README.md) · [宿主](../easy/run.py) · [图片审查示例](sheets/adapter.py) · [Easy 适配器](easy/adapter.py)

宿主负责加载 JSON 清单、列出操作、选择插件并启动 Python 子进程。桌面端使用相同的入口。插件读写自己的任务目录，主程序无需导入模型库、科学计算库或渲染器。

```sh
python lab/easy/run.py plugins
python lab/easy/run.py --plugin easy help
python lab/easy/run.py --plugin sheets status demo/anger
python lab/easy/run.py --plugin sheets preview demo/anger
```

## 3D 浮雕

`python lab/easy/run.py --plugin relief preview "D:/art/job"` 会查找 `p1/<tag>.psd` 和 `p1/layers_manifest_<tag>.json`。也可以传入 `p1` 目录。多份清单请加 `--tag 角色ID`。命令仅需要 Python 标准库，显示需要 WebGL 2。可用 `status` 检查输入。

当前读取 Easy 制作流程导出的未压缩、普通混合、图层不透明度为 100% 的扁平 8 位 RGB PSD。像素可包含透明度。清单须与 PSD 的画布、顺序和各层边界对应，包含 `face_base`。任意命名的 PSD、RLE 压缩、PSB、智能对象和任意剪贴组尚未支持。单个文件上限 512 MiB。

按图层角色生成弯曲网格和 UV，保留前后层次，模拟眨眼、呼吸和头发摆动。显示模式可左右各转 28°，超出原画的遮挡区可能露出接缝。静态 GLB 记录中性姿态的正面曲面与纹理，不保存预览时间轴、间距或镜头设置。不同查看器的半透明排序可能不同。预览页与 GLB 内嵌立绘数据，请妥善保管。

## 添加本机插件

在仓库外创建一个文件夹，例如 `D:/tools/file-count/`，将以下两份文件放在同一目录。

**plugin.json**

```json
{
  "api": 1,
  "id": "files",
  "name": "统计文件",
  "input": "directory",
  "actions": ["status"],
  "entry": "main.py"
}
```

**main.py**

```python
import argparse
import json
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument("action", choices=["status"])
p.add_argument("folder", type=Path)
args = p.parse_args()
print(json.dumps({"files": sum(f.is_file() for f in args.folder.iterdir())}))
```

在仓库的 `lab/plugins.local.json` 登记清单路径。也可以将环境变量 `LAYER_MOTION_PLUGINS` 指向一份绝对路径的配置文件。

```json
{
  "default": "easy",
  "manifests": ["D:/tools/file-count/plugin.json"]
}
```

运行 `python lab/easy/run.py --plugin files status demo/anger`。重启桌面程序可刷新列表。本示例也可以在桌面选择「打开目录」和「任务状态」，结果会显示在日志里。用 [sheets](sheets/plugin.json) 作为样板可增加桌面预览。

## 约定

- `api` 固定为整数 1。ID 和操作名用英文字母或数字开头，后续可加下划线或连字符，最多 64 个字符。ID 和操作不能重复。`plugins` 及 `help` 供宿主使用。
- `entry` 是清单目录内的相对 `.py` 路径。宿主不从图片、任务或当前工作目录自动发现插件。列出插件只读取配置文件并检查入口路径。
- 命令 `--plugin ID 操作 参数…` 使用宿主的 Python 执行入口文件，按参数逐个传递。工作目录保持为调用者的当前目录。插件可自行启动独立环境。标准输出和错误直接传递给调用者。处理结果宜在最后一行输出 JSON。成功退出码为 0，等待回填为 3，其余非零值表示未完成。
- `LAYER_MOTION_PLUGIN` 包含当前 ID，`LAYER_MOTION_OUTPUT` 是本机输出根目录。`preview` 需在 `<输出根目录>/preview/<ID>/index.html` 写入新页面。临时文件和资源放在对应插件子目录。请勿把输出目录或本机配置加入 Git。
- `"input": "directory"` 面向一个普通目录。桌面「打开目录」会将它传给 `preview`。`"input": "job"` 是默认值，使用含 `source.json` 的任务目录。桌面按钮根据清单中的操作启用。自定义操作可直接从 CLI 调用。
- 要复用完整制作面板，沿用 [Easy 各命令](../easy/README.md)的参数。`source.json` 至少保存 `tag` 和 `route`，分步拆层任务的 `route` 为 `image`。面板从 `p1/` 打开分层和质检，从 `build/review/<tag>/` 打开审查结果，从 `release/` 打开模型包。
- 只注册可信代码。独立进程继承当前用户权限和环境，可以读写文件或联网。插件清单校验只限制加载路径，无法隔离插件执行时的行为。

## Easy 的本地扩展

以下可选字段由 Easy 适配器读取。用绝对路径把它们合并进现有 `lab/easy.local.json`，保留已配置的 `python` 和 `home`。不需要的字段直接省略。

```json
{
  "guides": {
    "actor": {
      "sha256": "替换为原始立绘的64位小写十六进制摘要",
      "file": "D:/tools/local-guides/actor.py"
    }
  },
  "preview_script": "D:/tools/local-viewer/export.py"
}
```

- `image` 默认按原始图像文件 SHA-256 匹配标注。`--guide off` 强制走通用路径。`--guide actor` 要求指定标注与图像匹配。标注脚本依次接收原图、抠图结果、原始分层目录、角色 ID。写出 `<tag>.psd`、`layers_manifest_<tag>.json` 和 `original.png` 后，适配器接手边缘处理与质检。
- `preview_script` 依次接收任务目录、模型目录、角色 ID、目标 HTML 路径。它可接入使用者自行配置的渲染工具。`preview --static` 跳过此扩展。未配置扩展时，适配器调用图片审查插件生成静态页面。两种方式都先检查分层摘要和构建报告。
- 本机标注和渲染扩展在 Easy 的 Python 环境中运行。上游工具、模型权重、运行库及角色素材的使用范围请分别核对[第三方说明](../../THIRD_PARTY.md)。
