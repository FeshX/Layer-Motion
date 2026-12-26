# 依赖与发布边界

仓库以 [MIT](LICENSE) 发布原创文档、测试程序和构造样例的代码。外部源码由本地安装步骤获取。第三方程序、素材或权重保留原许可。

## 已用到的项目

| 项目与版本 | 选择的授权及署名 | 使用范围 |
| --- | --- | --- |
| [Lobe Live2D Editor](https://github.com/lobehub/lobe-live2d-editor/tree/757c23db601c104948b155d6d3c03e076f6dc275) | [MIT](https://github.com/lobehub/lobe-live2d-editor/blob/757c23db601c104948b155d6d3c03e076f6dc275/LICENSE) · 2026 LobeHub | 读取本地检出的图像处理、分层和类型模块 |
| [@webtoon/psd 0.4.0](https://github.com/webtoon/psd) | [MIT](https://github.com/webtoon/psd/blob/main/LICENSE) · 2021-present NAVER WEBTOON | 只读 PSD 图层 |
| [Iki](https://github.com/zeikar/iki) 的 @ikijs/editor 0.44.0、engine 0.16.0、format 0.15.0 | [MIT](https://github.com/zeikar/iki/blob/main/LICENSE) · 2026 Zeikar | 自动绑定、姿态求值、格式校验 |
| [Rigby2D v0.6.2](https://github.com/jaisurya-dev-art/rigby2d/tree/5ff59363a6d85ee125d3dd7f94b84fcc2280ad45) | MIT OR Apache-2.0，选 [MIT](https://github.com/jaisurya-dev-art/rigby2d/blob/v0.6.2/LICENSE-MIT) · 2026 jaisurya-dev-art | JS 工程、动画、图集、CLI 校验和 Unity 包的 C# 核心 |

Git 提交号在 [setup.mjs](lab/setup.mjs)，npm 版本、完整性和许可在 [package-lock.json](lab/package-lock.json)。四个 npm 包均核对了包内 LICENSE。Git、Node、.NET SDK 和 Unity 是另外安装的工具。

## 3D 浮雕与原生模型

[浮雕预览](lab/plugins/README.md#3d-浮雕)使用 Python 标准库、浏览器 WebGL 2 和本项目的静态 GLB 写入程序。See Through Studio 是本项目的展示名称。上游 See-through 推理项目没有随此版本分发。两个原生 Live2D 录屏展示本机外接工具的运行结果。角色原稿、专用标注、模型、完整纹理和实时渲染器均不随包分发。

## 原生 Live2D 外部工具

- [EasyVtuberLive2D 对照版本](https://github.com/yuyuyzl/EasyVtuberLive2D/tree/15f60358a878a5ebeaee89d645e5e307fd337067) 的仓库根目录未见独立许可文件。[上游说明](https://github.com/yuyuyzl/EasyVtuberLive2D/blob/15f60358a878a5ebeaee89d645e5e307fd337067/README.md)提到 THA4 与 Core 的许可，未据此认定 Easy 本身采用 MIT。公开仓库只提供本项目编写的接口，以独立进程调用使用者自行取得的工具。未包含 Easy 的脚本、提示文档、便携包或专用标注。
- [独立弹簧模块](lab/easy/MOTION.md)依据线性微分方程编写。仓库未包含旧版物理解算实现、第三方物理脚本、Cubism Web Framework 或调用 Core 的实时渲染器。外部制作工具生成的物理文件、它采用的解算与校验流程仍按各自条款使用。
- [THA4](https://github.com/pkhungurn/talking-head-anime-4-demo#license) 代码为 MIT，预训练模型为 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)。本地试验用到五个预训练文件。商用前须另行确认权重和具体用途的许可范围。
- [Cubism Core](https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html) 适用 Live2D 的专有协议。本项目自带的图片审查和风铃不加载 Core。若自行接入 SDK、提供可加载模型的工具或发布游戏，请先核对 [SDK 发布条件](https://www.live2d.com/zh-CHS/sdk/license/)和[可扩展性应用程序说明](https://www.live2d.com/zh-CHS/sdk/license/expandable/)。
- Python 科学计算环境和 VTube Studio 由使用者独立提供。私有立绘、任务文件、模型、预览载荷和所有打包结果均在 Git 之外。

## 只作为可选接口或调研对象

- [See-through 源码](https://github.com/shitagaki-lab/see-through/blob/main/LICENSE) 为 Apache-2.0。另查 [LayerDiff NF4](https://huggingface.co/24yearsold/seethroughv0.0.2_layerdiff3d_nf4) 和 [Marigold NF4](https://huggingface.co/24yearsold/seethroughv0.0.1_marigold_nf4) 的模型卡。保留导入结果的接口，不随源码包分发程序和模型。
- [PSD2Live](https://github.com/tsunehimatoi/psd2live) 主项目为 GPL-3.0。[Cubism SDK](https://www.live2d.com/zh-CHS/sdk/license/) 有独立许可。默认 2D / 2.5D 路径不需要这些依赖。正式交付 Cubism 游戏前单独核对发布条件。
- 单图网格重建实验可考虑 [TripoSR](https://github.com/VAST-AI-Research/TripoSR) 与 [MIT 权重](https://huggingface.co/stabilityai/TripoSR)、[Mesh2Motion 源码](https://github.com/Mesh2Motion/mesh2motion-app/blob/main/LICENSE-MIT.MD)。未集成。运行环境、模型、附带骨架和动画资产分别核对。

## 发布检查

1. 仓库包含原创文件、依赖说明、锁文件、测试和指定的[鲸尾角色录屏](demo/whale/NOTICE.md)及[平面动画样例](demo/anger/NOTICE.md)。其余输入、工作目录、模型权重和生成的工程保留在本地。提交前用 `git diff --cached --name-only` 检查暂存区。
2. 若复制第三方 MIT 源码、打包 JS 或分发含这些实现的二进制，保留对应版权及完整许可文本，按实际构建产物生成随包通知。此清单只提供来源，不能替代许可全文。参见 [MIT 正文](https://opensource.org/license/mit)。
3. 特别复查 Rigby2D 的[第三方清单](https://github.com/jaisurya-dev-art/rigby2d/blob/v0.6.2/THIRD_PARTY_NOTICES.md)和[商标说明](https://github.com/jaisurya-dev-art/rigby2d/blob/v0.6.2/TRADEMARKS.md)。完整编辑器含 Pyodide、CPython 等组件，展示资产另有授权。本仓库未包含其演示角色。
4. 依赖升级时重新核对代码、嵌入库、字体、图标、模型和样例。项目的 MIT 许可不授予用户输入图片、他人角色形象或品牌的权利。
