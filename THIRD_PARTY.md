# 依赖与发布边界

2026-12-15 核对。仓库以 [MIT](LICENSE) 发布原创文档、测试程序和构造样例的代码。外部源码由本地安装步骤获取。没有把第三方程序、素材或权重重新授权为 MIT。

## 已用到的项目

| 项目与版本 | 选择的授权及署名 | 使用范围 |
| --- | --- | --- |
| [Lobe Live2D Editor](https://github.com/lobehub/lobe-live2d-editor/tree/757c23db601c104948b155d6d3c03e076f6dc275) | [MIT](https://github.com/lobehub/lobe-live2d-editor/blob/757c23db601c104948b155d6d3c03e076f6dc275/LICENSE) · 2026 LobeHub | 读取本地检出的图像处理、分层和类型模块 |
| [@webtoon/psd 0.4.0](https://github.com/webtoon/psd) | [MIT](https://github.com/webtoon/psd/blob/main/LICENSE) · 2021-present NAVER WEBTOON | 只读 PSD 图层 |
| [Iki](https://github.com/zeikar/iki) 的 @ikijs/editor 0.44.0、engine 0.16.0、format 0.15.0 | [MIT](https://github.com/zeikar/iki/blob/main/LICENSE) · 2026 Zeikar | 自动绑定、姿态求值、格式校验 |
| [Rigby2D v0.6.2](https://github.com/jaisurya-dev-art/rigby2d/tree/5ff59363a6d85ee125d3dd7f94b84fcc2280ad45) | MIT OR Apache-2.0，选 [MIT](https://github.com/jaisurya-dev-art/rigby2d/blob/v0.6.2/LICENSE-MIT) · 2026 jaisurya-dev-art | JS 工程、动画、图集、CLI 校验和 Unity 包的 C# 核心 |

Git 提交号在 [setup.mjs](lab/setup.mjs)，npm 版本、完整性和许可在 [package-lock.json](lab/package-lock.json)。四个 npm 包均核对了包内 LICENSE。Git、Node、.NET SDK 和 Unity 是另外安装的工具。

## 只作为可选接口或调研对象

- [See-through 源码](https://github.com/shitagaki-lab/see-through/blob/main/LICENSE) 为 Apache-2.0。另查 [LayerDiff NF4](https://huggingface.co/24yearsold/seethroughv0.0.2_layerdiff3d_nf4) 和 [Marigold NF4](https://huggingface.co/24yearsold/seethroughv0.0.1_marigold_nf4) 的模型卡。保留导入结果的接口，不随源码包分发程序和模型。
- [PSD2Live](https://github.com/tsunehimatoi/psd2live) 主项目为 GPL-3.0。[Cubism SDK](https://www.live2d.com/zh-CHS/sdk/license/) 有独立许可。都不进入当前依赖树。正式交付 Cubism 游戏前单独核对发布条件。
- 真三维实验可考虑 [TripoSR](https://github.com/VAST-AI-Research/TripoSR) 与 [MIT 权重](https://huggingface.co/stabilityai/TripoSR)、[Mesh2Motion 源码](https://github.com/Mesh2Motion/mesh2motion-app/blob/main/LICENSE-MIT.MD)、[UniVRM](https://github.com/vrm-c/UniVRM/blob/master/LICENSE.txt)。未集成。运行环境、模型、附带骨架和动画资产分别核对。

## 发布检查

1. 仓库包含原创文件、依赖说明、锁文件、测试和指定的[演示素材](demo/anger/NOTICE.md)。其余输入、工作目录、模型权重和生成的工程保留在本地。提交前用 `git diff --cached --name-only` 检查暂存区。
2. 若复制第三方 MIT 源码、打包 JS 或分发含这些实现的二进制，保留对应版权及完整许可文本，按实际构建产物生成随包通知。此清单只提供来源，不能替代许可全文。参见 [MIT 正文](https://opensource.org/license/mit)。
3. 特别复查 Rigby2D 的[第三方清单](https://github.com/jaisurya-dev-art/rigby2d/blob/v0.6.2/THIRD_PARTY_NOTICES.md)和[商标说明](https://github.com/jaisurya-dev-art/rigby2d/blob/v0.6.2/TRADEMARKS.md)。完整编辑器含 Pyodide、CPython 等组件，展示资产另有授权。本仓库未包含其演示角色。
4. 依赖升级时重新核对代码、嵌入库、字体、图标、模型和样例。项目的 MIT 许可不授予用户输入图片、他人角色形象或品牌的权利。
