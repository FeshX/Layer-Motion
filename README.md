# Layer Motion

在一台电脑上制作 **2D 木偶动画**、**2.5D 立绘动作** 和 **原生 Live2D 模型**。前两条路径可以把预制动作交给 Unity 播放。原生模型由外接的 [EasyVtuberLive2D](https://github.com/yuyuyzl/EasyVtuberLive2D) 生成，可先审查分层和姿态图，再导出 VTube Studio 模型包。

[快速开始](#快速开始) · [原生 Live2D 与 Agent 命令](lab/easy/README.md) · [Unity 导入与实测](demo/anger/README.md) · [技术方案](PLAN.md) · [依赖与授权](THIRD_PARTY.md)

**v0.2.0**　下载并解压 [GitHub 发布包](https://github.com/FeshX/Layer-Motion/releases/tag/v0.2.0)，打开 [lab/easy/index.html](lab/easy/index.html) 即可拨动风铃。拖动后松手，调节风力、阻尼和播放速度，观察铃身、铃舌、纸签的回摆曲线。此示例无需安装 Python、模型或 SDK。

## 《愤怒入场》双模式对照

| 2D 木偶 · 点头、分束摆发 | 2.5D 立绘 · 转头、五官视差 |
| :---: | :---: |
| [![2D 木偶动画](demo/anger/puppet.gif)](demo/anger/puppet.mp4) | [![2.5D 转头动画](demo/anger/turn.gif)](demo/anger/turn.mp4) |
| [木偶动画 MP4](demo/anger/puppet.mp4) | [转头动画 MP4](demo/anger/turn.mp4) |

这两段动画由 Unity 6.3 渲染，每段 4 秒、30 fps、1448 × 1086。七束头发的发根跟随头部，发梢各有延迟。背景岩环的两端错开摆动，红色弧线单独起伏。下载仓库后打开 [双画面预览](demo/anger/index.html)，可放大脸部、切换原图和逐帧比较。

<details>
<summary>展开查看原画和分层方法</summary>

![愤怒入场原图](demo/anger/input.png)

第一次自动定位把上衣识别成了脸。依据[示例标注](demo/anger/guide.json)校正后，程序拆出身体、头部、双眼、嘴、七束头发、红色弧线、愤怒符号和岩环背景，共十五层。遮挡区按相邻笔触补色，眨眼及发丝交界处仍有少量压缩或残影。更换图片时需要调整标注与取色范围。

</details>

## 快速开始

### 桌面与原生模型插件

安装 Python 3.10+ 和 Tk，Windows 双击 [Start Layer Motion.cmd](Start%20Layer%20Motion.cmd)。其他系统可运行 `python lab/easy/studio.py`。本版实测环境为 Windows。

| 插件 | 能做什么 | 需要自备 |
| --- | --- | --- |
| `sheets` 图片审查 | 选择图片目录，点「生成预览」，按文件名查找，切换透明底和单列大图 | Python 标准库和浏览器 |
| `easy` 原生 Live2D | 导入立绘或分层 PSD，复核、构建、查看审查图、打包 VTS | 制作时需兼容版本的 Easy、计算环境、权重和运行库。查看已有审查图可只用 Python |

```sh
python lab/easy/run.py plugins
python lab/easy/run.py --plugin sheets preview demo/anger
python lab/easy/run.py --plugin easy help
```

通用图片默认手工回填缺失部件。已有分层可导入与 Easy 匹配的 PSD、图层清单和同画布透明原稿。模型输出含 `.moc3`、纹理、物理和 VTS 设置。公开版的原生模型预览显示静态审查图。实时渲染器、角色专用标注可在本机单独配置。

[制作步骤和 Agent 命令](lab/easy/README.md) · [插件接口与配置](lab/plugins/README.md) · [弹簧算法与测试](lab/easy/MOTION.md)

### 2D 木偶和 2.5D 立绘

准备 Git、Node.js 24、.NET 10 SDK。运行全部测试还需要 Python 3.10 或更高版本。首次安装需联网获取固定版本依赖。这两条路径可独立使用，不依赖外部模型、GPU 推理或云端密钥。

```sh
node lab/setup.mjs
npm --prefix lab ci --ignore-scripts --no-audit --no-fund
npm --prefix lab test
npm --prefix lab run demo
```

- `test` 检查 PSD 和合成图两条输入路径、关键帧回读、发根和背景网格，独立弹簧、插件加载及模型适配器。
- `demo` 在 `lab/output/anger-*/` 生成十五层 PNG、Rigby2D 工程、Iki 参数模型、Unity 运行资源和测试报告。每次运行使用新目录。
- [Unity 复测说明](demo/anger/README.md#unity-复测)介绍如何创建 Prefab、渲染帧序列和验证播放。这里的运行包采用 Rigby2D v0.6.2 的 JSON、Atlas 和 PNG 格式。原生 Live2D 的游戏接入需另外配置 Cubism SDK。

## 许可

原创代码和文档采用 [MIT](LICENSE)。《愤怒入场》的原图、预览和标注适用[演示素材说明](demo/anger/NOTICE.md)。外接工具各自保留原许可，THA4 预训练权重采用 CC BY-NC 4.0，Cubism Core 另有专有协议。使用前请核对[第三方清单](THIRD_PARTY.md)。
