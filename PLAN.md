# 从单图到游戏角色的本地工具方案

第三版 · [可复现实验](README.md) · [许可证清单](THIRD_PARTY.md)

**三种模式共用参考图。** 2D 木偶与 2.5D 立绘共享图层修正、动作库和 Unity 导出。需要面捕和动态口型时选 EasyVtuberLive2D。已有匹配图层表的 PSD 可直接走边缘检查和蒸馏。

| 选择 | 最适合 | 制作流程 | 交付限制 |
| --- | --- | --- | --- |
| 2D 木偶剪辑 | 剧情对话、手臂挥动、点头、镜头推拉 | 拖动关节 → 骨骼和换图 → 动作片段 → 多轨剪辑 | 可自由编辑时间轴。交互动作与整段过场分开导出 |
| 2.5D 立绘 | 单图做出 Live2D 风格的转头、呼吸、眨眼和开口 | 校正脸和五官 → 参数化网格 → 预览滑杆 → 烘焙动作 | 有纵深错觉。首版只将选好的动作交给 Unity，保留参数母版 |
| 原生 Live2D | VTube Studio、动作追踪、连续口型 | 标注或分层 PSD → THA4 离线采样 → .moc3 和 .model3.json | 需要外接制作工具，适合正面立绘，无法绕到背面 |

运行时使用 `.model3.json` 加载 `.moc3` 和配套资源。需要可编辑 `.cmo3` 时另行交接分层原稿和命名表，在 Cubism Editor 中完成编辑。参见 [Cubism 文件类型](https://docs.live2d.com/zh-CHS/cubism-editor-manual/file-type-and-extension/)和 [SDK 许可](https://www.live2d.com/zh-CHS/sdk/license/)。

## 一、重新选型

| 环节 | 采用的项目 | 取舍 |
| --- | --- | --- |
| 普通图片快速拆层 | [Lobe Live2D Editor](https://github.com/lobehub/lobe-live2d-editor) 的 [segmentation.ts](https://github.com/lobehub/lobe-live2d-editor/blob/757c23db601c104948b155d6d3c03e076f6dc275/src/core/segmentation.ts) | MIT。纯本地像素规则，无需权重。适合透明或简单背景、五官清楚的正脸。复杂刘海、侧脸、肤色和发色接近时允许框选修正 |
| 读取现有图层 | [webtoon/psd](https://github.com/webtoon/psd) 和同画布 PNG | MIT。读取位置、透明度与像素。复杂混合、智能对象等先在绘图软件烘焙副本，保留 PSD 原件 |
| 骨骼、剪辑、游戏运行时 | [Rigby2D v0.6.2](https://github.com/jaisurya-dev-art/rigby2d/tree/v0.6.2) | 自有代码双许可，选择 MIT。复用 [AutoRig](https://rigby2d.com/docs/autorig.html)、[场景时间轴](https://rigby2d.com/docs/scenes.html)、[MCP](https://rigby2d.com/docs/mcp.html) 和 [Unity 包](https://github.com/jaisurya-dev-art/rigby2d/blob/v0.6.2/runtimes/unity/com.rigby2d.unity/README.md)。不分发整个上游编辑器 |
| 脸部参数、网格与转头 | [Iki](https://github.com/zeikar/iki) 的 [editor](https://github.com/zeikar/iki/tree/main/packages/editor)、engine、format | MIT。用程序从图层建参数模型，在 WebGL2 预览。自行编写的桥接代码把动作采样成 Rigby2D 网格关键帧 |
| 高质量分层插件 | [See-through](https://github.com/shitagaki-lab/see-through) | 可选外部进程或直接导入已有分层结果。源码 Apache-2.0，权重另查。默认路径不依赖 GPU 和模型下载 |

保留备选项。[OpenBone](https://github.com/UXCentury/open-bone) 也有 Unity 和 MCP，本次优先满足剪辑体验，并减少[运行包的附加依赖](https://github.com/UXCentury/open-bone/blob/v0.4.20/runtimes/csharp/unity/com.openbone.runtime/README.md)。[LayerForge](https://github.com/jdbd25414-ops/LayerForge) 可参考蒙版校正，但依赖另行下载的 SAM 2。[Anime2.5DRig](https://github.com/852wa/Anime2.5DRig) 可参考 See-through 图层映射。[PSD2Live](https://github.com/tsunehimatoi/psd2live) 主程序采用 GPL-3.0，本版不把它列入默认依赖。

## 二、用户怎样制作

### 导入一次，两个模式共用改动

左侧图层树，中间画布，右侧随选中对象显示关节、部件、参数和待修问题。底部在“动作剪辑”和“参数关键帧”间切换。原图与重组图可叠加，拖动头、眼、嘴和肩部检查露底。允许从任意一步保存并继续。

1. 平面图片先自动定位脸框、双眼、嘴和颈部，允许拖框重算。拆不出手臂时允许手工画蒙版、设置肩肘支点或换图。被遮住的内容需要补画或用外部工具补全。
2. See-through 路径保留主 PSD、深度 PSD 与元数据，防止误读深度图。保留原始尺寸、推理缩放、补边和图层偏移。8 GB 显存机器优先测试[低显存路径](https://github.com/shitagaki-lab/see-through#low-vram-users)，与 THA4 推理串行，单独验证峰值显存和速度。
3. 统一存储 `layers.json` 与透明 PNG。每个部件记录稳定 ID、语义、角色自身左右、画布矩形、层序、锚点、遮罩、来源、文件哈希与人工锁定状态。分层重跑只替换未锁定的结果。未知部件进入待分类列表，不能静默丢弃。
4. Lobe 的 `eye_l` 在测试图里位于画面左侧，映射到 Iki 的 `eye_R`。See-through 的 `eyewhite`、`irides`、`eyelash` 和 `eyebrow` 分别映射到眼白、虹膜、睫毛和眉毛，先确认左右。剔除全透明占位层。只有嘴线时提示补开口、口腔或换图。衣物和躯干可合成绑定用副本，原件保持可编辑。

### 模式 A　2D 木偶剪辑

为躯干、头、上臂、前臂、手建立父子关系。默认刚性纸片，肘部和头发可开启软网格。自动生成骨架后让用户拖动关节修正旋转中心。缺少手臂分层时先完成头部动作。

提供“待机、说话、点头、挥手”动作库。用户把动作拖上角色轨，裁剪、拆分、变速、循环和交叉淡化，另设背景、镜头和音频。举例，一段六秒对话可先待机一秒，再边说话边点头四秒，最后回到待机。游戏接单个动作名，过场接场景时间轴。预渲染序列帧可作为兼容输出。

上游[场景功能](https://rigby2d.com/docs/scenes.html)覆盖主要剪辑交互。当前原型只验证骨骼动画。场景包含镜头、音频、轨道和多个角色，需单独验证场景导出和播放。普通骨骼 JSON 只作为角色动作载体。

### 模式 B　单图做出有纵深的 2.5D 立绘

保存可调的 `.iki` 母版。生成脸部网格和变形器。先提供左右转头、歪头、眨眼、开口和呼吸滑杆，再加入发梢摆动及眼球追踪。首轮验收用正面和左右 15°，对照嘴线、下巴、鬓角、虹膜裁切和颈部接缝。

**固定动作交付**　从中性姿态取得网格和 UV，对目标姿态求顶点位置，将相对中性的偏移写进关键帧。正式版按中间帧误差自适应增加采样点，并对不变部件去重。眼皮遮罩、图层切换、绘制顺序、透明度和弹簧物理分别处理，单靠顶点差不能完整还原。

**实时交互交付**　如果游戏需要任意视线跟随、连续口型或多个参数同时作用，另做 Unity 参数驱动器。先验证转头和口型组合的插值误差，达标后再加物理。固定片段无法覆盖的姿态继续留在母版。要求官方格式时走 Cubism 分支。

### 模式 C　原生 Live2D

[原生模型工作流](lab/easy/README.md)通过[插件清单](lab/plugins/README.md)分派桌面和 Agent 命令。制作插件作为独立进程运行，用户自行配置 Easy、THA4 和运行库。通用图片默认手工回填。已有 PSD 可直接做边缘和分层检查。编译后检查姿态、眼口、物理和 VTS 模拟报告。公开版内置静态审查图浏览，实时预览可用自备脚本扩展。[独立弹簧](lab/easy/MOTION.md)用于展示和交互预演，模型内物理由外接工具生成。

### 模式 D　3D 浮雕

[relief 插件](lab/plugins/README.md#3d-浮雕)直接读取 Easy 分层原稿和清单。它根据各部位估算正面曲率，建立带原画 UV 的网格。WebGL 2 预览支持转动、眨眼、呼吸、发梢摆动与图层间距检查，静态 GLB 导出保留网格和纹理。适用范围是小角度观察正面立绘。大角度可能露出交界处的补色。

### 后续实验　从单图重建完整网格

候选为 [TripoSR](https://github.com/VAST-AI-Research/TripoSR) 单图转静态网格 → 人工检查背面、薄片与手指 → [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app) 对齐骨架和动作 → [UniVRM / UniGLTF](https://github.com/vrm-c/UniVRM) 导入 Unity。TripoSR 的[权重卡](https://huggingface.co/stabilityai/TripoSR)标注 MIT。先验证 GLB 的材质、缩放和关节。制作 VRM 还要检查人形骨骼、表情和元数据。该分支未运行。

## 三、本地应用和 Agent

建议用 TypeScript 开发本地界面和 Node.js 工作进程，以 WebGL2 预览。GPU 分层或重建放到隔离的本地 Python 进程。首版用回环地址提供界面，Agent 通过 stdio MCP 调同一组项目操作。桌面封装在流程稳定后再选。无云端模型和远程上传的默认步骤。

| 拟提供的工具 | 行为与结果 |
| --- | --- |
| `project.import`、`layers.split` | 根据单图、PSD、现有项目选择入口。返回文件哈希、输出和进度任务 ID |
| `layers.review`、`layers.patch` | 返回缺件、左右冲突和露底区域。保存局部改动和锁定信息 |
| `rig.build` | 选择 `puppet` 或 `portrait`，从同一版图层生成独立工程 |
| `clip.compose`、`pose.check` | 编排动作，输出对照图和验证报告。可复用 Rigby2D 的 [MCP 工具](https://rigby2d.com/docs/mcp.html) |
| `export.unity`、`job.status` | 写出运行包、变更列表和导入说明。可轮询、取消并按输入哈希复用结果 |

这些接口是设计稿。路径限定在选定项目目录，写入前检查版本，输出按版本保存。避免让 Agent 直接执行任意脚本。接口只操作授权项目文件，不启动公共网络服务。

## 四、Unity 接入和验证结果

按[运行时说明](https://github.com/jaisurya-dev-art/rigby2d/blob/v0.6.2/runtimes/unity/com.rigby2d.unity/README.md)通过 Package Manager 安装固定版本。

```text
https://github.com/jaisurya-dev-art/rigby2d.git?path=/runtimes/unity/com.rigby2d.unity#v0.6.2
```

将同名 `.json`、`.atlas` 和贴图页 `.png` 放在同一目录，使用 `.atlas` 生成的骨骼资产。在项目中保留稳定的外层 Prefab，将生成资源放在子层。重新导出时保留 `.meta`、游戏脚本、碰撞体与对话引用。动作使用稳定 ID，如 `idle`、`talk`、`nod`。其他引擎后续可读取同一运行包或序列帧。

**已完成两组独立实验。** [测试](lab/smoke.test.mjs)使用同一份程序绘制的 256 × 256 样图。直接读六层 PSD 作为对照，再只传入合成后的 RGBA 像素测试本地拆图。两组均自动建立木偶骨架并验证头部倾斜、躯干保持和回正。2.5D 取正面、左右转头、闭眼和张嘴共九个采样时刻，用 [C# 核心](lab/dotnet/Program.cs) 回读导出动作。

| 输入 | 有效部件 | 2D 骨骼和图集 | 2.5D 关键时刻最大坐标误差 |
| --- | --- | --- | --- |
| 原 PSD | 6 层 | 通过 | 0.00000490 画布单位 |
| 合成后再拆 | 5 层，鼻子未单独切出 | 通过 | 0.00000493 画布单位以内 |

误差比较的是各自 Iki 模型和 C# 回读结果。它衡量转换精度，不能用来衡量拆层准确率或画面质量。两组转头网格都触发二进制 `.skel` 拓扑警告，当前仅交付 JSON。

**真实插画测试**　[《愤怒入场》实测](demo/anger/README.md)使用人工校正的 15 层素材。两种平面动作已在 Unity 6000.3.24f1 中渲染并通过 Prefab 播放检查。自动识别把上衣当成脸，实际制作仍需校正。原生 Live2D 在本机由 Web 版 Core 测试，未在 Unity 嵌入 Cubism SDK。See-through 推理、单图重建网格和统一桌面界面待实现。

## 五、开发顺序

1. **先做 Unity 验收场景。** 导入上述两组包，在目标 Unity 版本下检查 UV、透明边缘、遮挡、转头和循环。替换贴图再导入，检查 Prefab 引用。网格渲染若有问题，先保留 2D 动作和 2.5D 序列帧输出。
2. **实现剪辑与拆层校正。** 选择有授权的三类测试图，分别是透明底正脸、刘海遮眼、手臂遮挡。每类用原 PSD 与合成图并行制作，记录修正次数、耗时和缺层。验收六秒对话剪辑可保存、重开和导出。
3. **加入参数母版和动作烘焙。** 以左右转头叠加眨眼或开口为验收样例。比较中间帧像素、网格穿插、包体和播放帧率。需要实时追踪时再实现参数驱动。
4. **扩展外部适配器和 Agent。** 在 Easy 的本地命令行之外，加入 See-through 结果导入、可选本地执行和批量任务。单图重建网格单独排期。发布前复核[第三方条款](THIRD_PARTY.md)。
