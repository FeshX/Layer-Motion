# 原生模型与图片审查

[返回 See Through Studio](../../README.zh-CN.md) · [插件接口](../plugins/README.md) · [离线风铃](index.html) · [第三方许可](../../THIRD_PARTY.md) · [上游项目](https://github.com/yuyuyzl/EasyVtuberLive2D)

## 先试用

Windows 双击 [Start See Through Studio.cmd](../../Start%20See%20Through%20Studio.cmd)，或在仓库根目录运行 `python lab/easy/studio.py`。需要 Python 3.10 及以上版本和 Tk。原来的 `Start EasyVtuberLive2D.cmd` 仍可用。

启动后右上角可选「系统 / System」「简体中文」「English」。设置只保存到 `lab/language.local.json`，Agent 也可以设置 `SEE_THROUGH_LANG=en` 或 `SEE_THROUGH_LANG=zh`。外部工具的原始日志保留其原始语言。

- **relief** 选择「打开目录」后打开包含 `p1` 的任务目录，或直接选择 `p1`。点击「生成预览」可在浏览器中切换 2D 微动与 3D 浮雕。支持拖动视角、切换全身和半身、检查网格、调整图层间距、下载静态 GLB。详见[输入限制](../plugins/README.md#3d-浮雕)。
- **摆动实验** 可在浏览器中直接打开 [index.html](index.html)，拖动风铃或调节阻尼。它使用独立的[弹簧解算器](MOTION.md)。
- **sheets** 选择「打开目录」和「生成预览」，直接查看指定目录里的 PNG、JPEG 和 WebP。页面只引用原图，可切换底色、搜索和放大。这里不需要 Easy、SDK 或权重。
- **easy** 已有制作任务可选「打开任务」，选中含 `source.json` 的文件夹。「查看分层」打开透明合成和质检目录。用 `qc/tiles_400pct` 检查眼睫、虹膜和发丝边缘，用 `qc/stress_g7` 看抬头、拨动头发后有没有缺口。
- **生成预览** Easy 默认显示已有构建的审查图。可单独接入[本机渲染扩展](../plugins/README.md#easy-的本地扩展)。插件会更新 `lab/output/preview/插件ID/index.html`。扩展可能写入贴图、原生模型等私有数据，输出目录仅供本机使用。

下文命令均从仓库根目录执行。默认插件为 `easy`。如果在配置文件中改过默认插件，请在制作命令中使用 `python lab/easy/run.py --plugin easy 操作名 ...`。

## 安装 Easy 制作环境

请自行准备兼容的 [EasyVtuberLive2D](https://github.com/yuyuyzl/EasyVtuberLive2D)、Node.js、THA4、Cubism Core 和计算环境。使用 64 位 Python、NumPy、SciPy、OpenCV、Pillow、PyTorch 及上游指定依赖。桌面程序和 Agent 只通过子进程调用外部工具。

```powershell
python lab/easy/run.py plugins
python lab/easy/run.py --plugin easy help
python lab/easy/run.py setup --home "D:/tools/EasyVtuberLive2D" --python "D:/env/Scripts/python.exe"
python lab/easy/run.py doctor --test
```

桌面依次选择「工具目录」「选择 Python」「环境检查」。工具目录支持含 `scripts/workflow.py` 的项目、含该文件的脚本目录，或按 `skill/easyvtuber-live2d/scripts` 组织的工具根目录。指定目录只检查入口是否存在，请自行核实工具来源。桌面检查执行 `doctor`，加 `--test` 可调用工具自带的测试。

- 如果手头有与适配器固定摘要相符的 v9.4 便携包，可改用「便携包」或 `python lab/easy/run.py setup "D:/downloads/EasyVtuberLive2D-portable.7z"`。此方式需要支持 7z 的 tar，先核对压缩包和清单 SHA-256，再核验文件。仅允许缺少清单里的根目录 README。运行目录为 `third_party_local/EasyVtuberLive2D-portable`。
- `setup` 保存到 `lab/easy.local.json`，不会替你下载依赖或权重。可用 `EASYVTS_HOME`、`EASY_PYTHON` 覆盖工具目录和 Python 路径。若权重和 Core 不在工具根目录的 `deps/tha4` 和 `deps/cubism/live2dcubismcore.min.js`，请设置 `THA4_ROOT` 和 `CUBISM_CORE`。
- Windows 版默认将 `OMP_NUM_THREADS`、`OPENBLAS_NUM_THREADS`、`OPENCV_FOR_THREADS_NUM` 设为 1，以降低本机原生库并行处理时意外退出的风险。会保留调用者已设置的值。此设置只作用于工具子进程。
- Agent 可以直接使用下面的命令。用 `npm --prefix lab run easy -- ...` 时相对路径从 `lab` 起算，直接执行 Python 命令时从当前工作目录起算。

## 新建任务

每个任务使用新目录。桌面端自动在 `lab/output` 中分配目录。命令行示例中的输入路径需换成自己的文件路径。立绘如有本机专用标注，`image` 会按文件摘要匹配。没有标注时按通用拆层流程处理。可用 `--guide off` 强制通用模式。

### 通用正面立绘

```powershell
python lab/easy/run.py image lab/output/actor "D:/art/front.png" --tier fullbody --tag actor
python lab/easy/run.py plan lab/output/actor
python lab/easy/run.py ownership lab/output/actor "D:/art/ownership.json"
python lab/easy/run.py bangs lab/output/actor
python lab/easy/run.py layers lab/output/actor
```

这些命令分步执行，中间需要回填图片和检查分层。桌面端对应「正面立绘」「定位」「部件归属」「检查前发」「完成分层」。

- `image` 接收透明底或适合抠像的单色背景图，尽量选无遮挡的正脸。已有透明通道会保留，复杂背景需先单独分离。胸像改用 `--tier head`。可检查 `p0/art.png`。
- `plan` 生成部件色块任务。已有合适的色块图可加 `--color-id "D:/art/id.png"`。检查 `p1/work/color_id_preview.png`，以 `ownership.template.json` 为起点另存 `ownership.json`，保持图像摘要和画布尺寸。校正部件归属、缺失配饰和遮挡顺序，核对无误后设 `"reviewed": true`，把该文件交给 `ownership`。
- `bangs` 在前发合成阶段暂停，检查 `p1/work/w1_hair_m0_review.png` 后再运行 `layers`。指定任务重绘可追加 `--only` 和上游任务名。分层修改后需重新核对 PSD 和生成参数。
- `plan`、`bangs` 和 `layers` 默认 `--backend manual`。退出码 **3** 和最后一行 JSON 中的 `needs_images` 表示等待图片。读取列出的 `*.manual_task.json`，按提示准备对应部件，放到各自 `expected_output_png` 指定的位置，再重复该步骤。按任务所列尺寸、位置和透明区域绘制，后续运行会复用已存在的结果。
- 需要外部补绘时，命令行支持显式选择 `--backend gemini --model 模型名`、`--backend openai --model 模型名`、`--backend cohub` 或 `--backend command`。端点、凭据或自定义命令由使用者按上游说明配置。外部服务可能上传图像并产生费用，本地示例没有调用这些服务。不要在命令或工程文件中写入密钥。

### 已有 Easy 分层 PSD

```powershell
python lab/easy/run.py psd lab/output/imported "D:/art/actor.psd" "D:/art/layers_manifest_actor.json" "D:/art/original.png" --tag actor
```

图层需为 Easy 可读取的扁平分层结构，清单中的角色、图层名、剪贴关系及画布尺寸必须匹配。第三个输入是同画布的透明原稿。普通任意命名的 PSD 需先整理，只有合并图时用通用立绘入口。

- 原始分层导入后会校正边缘并另存一份。保留原始 PSD 与同目录的清单和原稿，方便之后修改。
- 已精修的 PSD 需要保留同目录的闭嘴合成图和 `edges/report.json`。程序核对原报告，逐字节复制分层并重新运行质量检查，避免对发梢和睫毛做两次边缘处理。需要改图时请从原始分层开始。

## 蒸馏、检查和交付

```powershell
python lab/easy/run.py status lab/output/actor
python lab/easy/run.py build lab/output/actor --reviewed-psd 把这里换成核对过的psd_sha256
python lab/easy/run.py preview lab/output/actor
python lab/easy/run.py pack lab/output/actor --reviewed
```

| 阶段 | 文件和操作 |
| --- | --- |
| 分层 | `p1/` 中的 PSD、图层清单和闭嘴合成图。查看质检图后，从 `status` 末行 JSON 复制 `psd_sha256` |
| 编译 | `build` 默认使用 `fit.json` 和 `--gpu-fraction 0.43`。`--profile` 指定其他参数文件。用 `--build v2` 在新目录复测，并在后续命令中保持相同选项。完全相同的分层可用 `--rig` 指向先前的原始 `p2/rig_bundle.json`，保留旁边的 `tha4_anchors.npz` |
| 复核 | `build/result.json` 列出错误。`build/review/角色名/` 中有九姿态对比、眨眼、口型、发丝、边缘和面捕模拟报告。自动报告通过后，仍需看图和检查动态 |
| 预览 | 软性问题会提示试用状态。存在硬错误、缺少报告或分层变化时须重新检查。加 `--static` 可跳过本机渲染扩展，直接查看已有的静态审查图 |
| 打包 | 人工确认后运行 `pack --reviewed`。保留上游的哈希、变形和物理检查。有软性问题、面捕模拟未通过或跳过审查时会阻止打包。默认输出 `release/角色名_VTS.zip`，自定义构建版本则写入该版本的 `release` 子目录 |
| 游戏引擎 | 原生模型位于 `build/p3/model_角色名/`。导入 Unity 需要另配 Cubism SDK。项目现有的 [Unity 播放测试](../../demo/anger/README.md#unity-复测)覆盖 2D 和 2.5D |

解压 VTS 模型包，保留 `model_角色名` 文件夹及贴图子目录，放入 VTube Studio 的模型目录。重新扫描模型后检查追踪、发梢和口型。

原生模型包包含 `.moc3`、`.model3.json`、`.physics3.json`、`.cdi3.json`、`.vtube.json` 和纹理。保留 PSD 方便修图，包内没有 Cubism Editor 的 `.cmo3` 工程。编译阶段使用 THA4，播放阶段由模型运行时负责。预训练权重是非商用许可，使用范围见[第三方说明](../../THIRD_PARTY.md)。
