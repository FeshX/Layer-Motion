# 《愤怒入场》从单图到 Unity

这张图把人物、红色弧线和灰黑色背景合在了一起。人物侧着头，白色衣服又比脸占据更多画面。直接运行自动定位时，系统把衣服当成了脸。

[原始 PNG](input.png) · [2D 木偶实录](puppet.mp4) · [2.5D 立绘实录](turn.mp4) · [风铃实验](../../lab/easy/index.html) · [素材说明](NOTICE.md)

![愤怒入场原图](input.png)

点击「风铃实验」可以在离线浏览器中观察三个部件的回摆。制作原生模型请参阅[插件与桌面使用说明](../../lab/easy/README.md)。

## 看两个平面动作的区别

下载仓库后，用浏览器打开本目录的 `index.html`，保留同目录的 PNG、两段 MP4。点「脸部特写」看眼皮和发梢，点「分层定位」看自动框与人工参考框。空格暂停，左右方向键逐帧切换。

| 观察位置 | 木偶动作 `glare` | 立绘动作 `parallax` |
| --- | --- | --- |
| 头部 | 围绕颈部支点旋转 | 脸、眼睛和嘴在转头时有不同的位移 |
| 发梢 | 七束各自延迟和弯曲 | 七束发丝跟随转头网格，风力更强 |
| 岩环 | 两端错开摆动，最大单轴位移约 78 像素 | 岩环和红弧分开运动，岩环最大单轴位移约 99 像素 |
| 躯干 | 通过骨骼倾斜和缩放表现呼吸 | 顶点随高度变化，靠近画面底部的位移减小 |
| 红色弧线和愤怒符号 | 独立控制 | 独立控制 |

## 怎么复现

准备 Git、Node.js 24、.NET 10 SDK 和 Python 3.10+。首次安装需要联网。在仓库根目录运行下列命令。

```sh
node lab/setup.mjs
npm --prefix lab ci --ignore-scripts --no-audit --no-fund
npm --prefix lab test
npm --prefix lab run demo
```

在终端查找 `Output` 即可看到本次运行目录。程序读取 [guide.json](guide.json) 中的轮廓、旋转支点和眼线角度。分层阈值和动作幅度也针对这张画调整过，直接替换图片需要重做标注。

| 生成文件 | 用途 |
| --- | --- |
| `parts/*.png` 和 `parts/layout.json` | 十五个裁切部件和它们在原画布上的坐标 |
| `baseline.json` 和 `check.json` | 初始定位、图集检查、首尾坐标和运动幅度 |
| `puppet.rigby` 和 `turn.rigby` | 可以在 Rigby2D 中继续编辑的两版动作 |
| `portrait.iki` | 包含躯干、头部、双眼和嘴的五层参数模型。最终特效和部分动作在后续烘焙时加入 |
| `puppet`、`turn` 各自的 `.json`、`.atlas` 和 `.png` | 导入 Unity 的两组运行时文件 |

## Unity 复测

1. 使用独立空白 Unity 工程。本例使用 Unity 6000.3.24f1 和内置渲染管线。通过 Package Manager 的 Git URL 选项安装 [Rigby2D v0.6.2](https://github.com/jaisurya-dev-art/rigby2d/blob/v0.6.2/runtimes/unity/com.rigby2d.unity/README.md)。

   ```text
   https://github.com/jaisurya-dev-art/rigby2d.git?path=/runtimes/unity/com.rigby2d.unity#v0.6.2
   ```

2. 仅将上表最后一行的六个运行时文件放入 `Assets/Anger/`。等待图集导入完成。在空场景中拖入任意一个 `.atlas`，选对应的动画，勾选循环。两版都带背景，放在同一位置会互相遮挡。
3. 使用 4∶3 画幅，正交相机位于 (0, 0, -10)，Size 设为 5.43。进入播放模式。

要执行批处理检查，可将 [Editor 脚本](../../lab/unity/Editor)复制到该测试工程的 `Assets/Editor/`。关闭编辑器后，从命令行运行以下命令。将 `<Unity>` 替换为编辑器程序路径，`<Project>` 替换为测试工程路径。第一个脚本会创建或覆盖测试工程内的两个同名 Prefab，并将帧序列写入 `Library/LayerMotion/`。第二个脚本自动进出播放模式，检查两个 Prefab 的顶点是否移动，执行结束后退出编辑器。

```sh
"<Unity>" -batchmode -projectPath "<Project>" -executeMethod RenderCheck.Run -quit -logFile render.log
"<Unity>" -batchmode -projectPath "<Project>" -executeMethod PlaybackCheck.Run -logFile playback.log
```

## 这次实测发现了什么

- 自动脸框左上角为 (826, 467)，人工参考框为 (904, 253)，两框无交集。人工标注后拆出岩环背景、红弧、身体、头部、双眼、嘴、愤怒符号和七束头发，共十五层。
- 发根跟随头部，发束由根到梢逐渐弯曲。修改 `guide.json` 的 `strands` 可调整根部、末梢、弯曲量 `bend` 和延迟秒数 `delay`。最长发束的局部末端最大位移在木偶版约 66 像素，在立绘版约 84 像素。`check.json` 同时记录 C# 回读的首尾网格边旋转差，避免整块随头平移被误判为发束运动。
- 每版检查 121 个姿态（含循环终点），首尾顶点最大差值为 0。两版在 Unity 播放模式中重新加载 Prefab 后都能自动播放。实录各 4 秒、120 帧、1448 × 1086，无音轨。
- 闭眼时眼线有压缩感，红色符号边缘和头发遮挡处偶有残影。遮挡区按相邻笔触补色，首帧和原图有少量边缘差异。没有补画口腔，也未运行 See-through 推理。
