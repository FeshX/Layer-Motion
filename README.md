# Layer Motion

用一张立绘，在本地制作 **2D 木偶动画**和 **2.5D 转头动画**，再导入 Unity。这个命令行原型提供分层、绑定、动作烘焙和播放验证的完整示例。

[快速开始](#快速开始) · [Unity 导入与实测](demo/anger/README.md) · [技术方案](PLAN.md) · [第三方依赖](THIRD_PARTY.md)

## 《愤怒入场》同一张画，两种动作

| 2D 木偶 · 骨骼带动整片头发 | 2.5D 立绘 · 五官产生视差，发梢独立摆动 |
| :---: | :---: |
| [![2D 木偶动画近景](demo/anger/puppet.gif)](demo/anger/puppet.mp4) | [![2.5D 转头动画近景](demo/anger/turn.gif)](demo/anger/turn.mp4) |
| [查看完整木偶动画 MP4](demo/anger/puppet.mp4) | [查看完整转头动画 MP4](demo/anger/turn.mp4) |

两段动画均由 Unity 6.3 渲染。上方展示脸部近景，完整视频各 4 秒、30 fps、1448 × 1086。

<details>
<summary>展开查看原画和分层过程</summary>

![愤怒入场 · 原始立绘](demo/anger/input.png)

第一次自动定位把上衣识别成了脸。校正轮廓和关节点后，程序拆出八层，分别控制身体、头部、双眼、嘴、红色弧线、愤怒符号和背景。两版动画首帧在视频编码前均与原画逐像素一致。眨眼时的眼线压缩和遮挡边缘仍需改进。

</details>

**只想看效果？** 下载并解压仓库，用浏览器打开 [demo/anger/index.html](demo/anger/index.html)。两段视频可以同步播放、慢放、逐帧对比，还能切换到原图查看自动识别偏差。无需安装 Unity。

## 快速开始

准备 Git、Node.js 24 和 .NET 10 SDK。首次安装需联网获取固定版本的依赖。运行示例无需 GPU 推理、模型权重或云端 API 密钥。

在仓库根目录执行以下命令。

```sh
node lab/setup.mjs
npm --prefix lab ci --ignore-scripts --no-audit --no-fund
npm --prefix lab test
npm --prefix lab run demo
```

- `test` 用相同的简单图形测试分层 PSD 和合成单图两条路径。C# 回读器逐个比对网格关键帧。
- `demo` 在 `lab/output/anger-*/` 生成《愤怒入场》的八层 PNG、Rigby2D 工程、Iki 参数模型、Unity 运行资源和测试报告。每次运行使用新目录。
- [Unity 复测说明](demo/anger/README.md#unity-复测)介绍如何生成 Prefab、渲染帧序列和验证播放模式。测试使用 Rigby2D v0.6.2，运行包采用 JSON、Atlas 和 PNG。

## 工作原理

| 阶段 | 实现 |
| --- | --- |
| 读取和拆层 | 用 [webtoon/psd](https://github.com/webtoon/psd) 读取 PSD。单图先用 [Lobe Live2D Editor](https://github.com/lobehub/lobe-live2d-editor) 定位，再根据示例标注修正 |
| 2D 木偶 | 用 [Rigby2D](https://github.com/jaisurya-dev-art/rigby2d) 建立骨骼层级，为关节和特效设置关键帧 |
| 2.5D 立绘 | 用 [Iki](https://github.com/zeikar/iki) 计算转头和呼吸，将网格变化烘焙到动作中 |
| Unity 播放 | 使用 Rigby2D 的 C# 运行时，并通过 [Unity 检查脚本](lab/unity/Editor) 复测 |

当前示例使用[针对这张画的标注](demo/anger/guide.json)和颜色阈值。更换立绘后需要重新校正。2.5D 交付的是预制动作。桌面编辑器、See-through 推理、Agent 接口、官方 Cubism 文件导出和真三维重建仍在[规划中](PLAN.md)。

## 许可

原创代码和文档采用 [MIT](LICENSE)。原画、动画预览和对应标注适用[演示素材说明](demo/anger/NOTICE.md)。外部工具和依赖各自保留原许可，见[第三方清单](THIRD_PARTY.md)。
