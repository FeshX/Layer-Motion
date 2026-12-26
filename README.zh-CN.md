<div align="center">

# See Through Studio

**从分层立绘制作 2D 动画、3D 浮雕和原生 Live2D**

[English](README.md)　·　**简体中文**　·　[日本語](README.ja.md)　·　[한국어](README.ko.md)

[下载 v0.3.0](https://github.com/FeshX/Layer-Motion/releases/tag/v0.3.0)　·　[插件接口](lab/plugins/README.md)　·　[第三方许可](THIRD_PARTY.md)

</div>

<table>
<tr>
<td width="50%" align="center"><a href="demo/whale/idle.gif"><img src="demo/whale/idle.gif" width="100%" alt="01 · 2D 静止系 Live2D"></a><br><b>01 · 2D 静止系 Live2D</b><br>保持正面姿势，眨眼、呼吸，发梢随风摆动。</td>
<td width="50%" align="center"><a href="demo/whale/relief.gif"><img src="demo/whale/relief.gif" width="100%" alt="02 · 3D 浮雕转动"></a><br><b>02 · 3D 浮雕转动</b><br>给图层生成带深度的曲面，转动视角观察遮挡。</td>
</tr>
<tr>
<td width="50%" align="center"><a href="demo/whale/native.gif"><img src="demo/whale/native.gif" width="100%" alt="03 · 原生 Live2D 转头"></a><br><b>03 · 原生 Live2D 转头</b><br>用生成的 .moc3 演示转头、歪头和口型。</td>
<td width="50%" align="center"><a href="demo/whale/body.gif"><img src="demo/whale/body.gif" width="100%" alt="04 · 全身视差"></a><br><b>04 · 全身视差</b><br>观察长发、围裙和鲸尾前后的距离。</td>
</tr>
</table>

四段动图来自**同一份 40 层鲸尾角色立绘**。左列录自本机原生 Live2D 模型，右列录自项目自带的 WebGL 2 预览器，每段循环 6 秒。仓库仅提供这组角色的演示画面，原稿和模型留在本机。

## 在本机试用

1. 解压[发布包](https://github.com/FeshX/Layer-Motion/releases/tag/v0.3.0)，直接用浏览器打开 [lab/easy/index.html](lab/easy/index.html)，无需安装就能拨动风铃。
2. 桌面端需要 Python 3.10+ 和 Tk。Windows 双击 [Start See Through Studio.cmd](Start%20See%20Through%20Studio.cmd)，也可运行 `python lab/easy/studio.py`。右上角默认跟随系统，可手动选择简体中文或 English，偏好保存在本机。
3. 先用 `sheets` 打开图片目录。已有分层任务时，切换到 `relief`，打开任务目录并点击「生成预览」。

| 插件 | 输入 | 输出 |
| --- | --- | --- |
| `sheets` 图片审查 | PNG、JPEG 或 WebP 文件夹 | 可搜索、切换底色的本地审查页 |
| `relief` 3D 浮雕 | Easy 任务或 `p1` 目录，包含未压缩的 8 位 RGB PSD 和 `layers_manifest_<tag>.json` | 2D 微动、3D 旋转、网格检查和静态 GLB |
| `easy` 原生模型 | 正面立绘，或匹配的 PSD、图层清单和透明原稿 | 调用自备的 [EasyVtuberLive2D](https://github.com/yuyuyzl/EasyVtuberLive2D) 复核分层、生成模型、打包 VTube Studio |

**3D 的范围**　程序根据部件类型估算深度，生成带纹理的正面曲面。视角可左右各转 28°。导出的 GLB 为静态模型，不包含背面重建、骨骼动画或 VRM 绑定。原生 Live2D 是单独的二维模型。公开版 Easy 默认显示静态审查图，实时渲染器可自行接入。

## 本地命令

在仓库根目录运行，示例路径换成自己的素材目录。最后一行 JSON 给出预览路径。分层预览页面内嵌纹理，请保留在本机。

```sh
python lab/easy/run.py plugins
python lab/easy/run.py --plugin relief preview "D:/art/my-job"
python lab/easy/run.py --plugin sheets preview "D:/art/images"
```

Easy 制作需要另备兼容的工具、权重和运行库。普通立绘默认手动回填 PNG，退出码 `3` 表示正在等待图片。[原生模型制作步骤](lab/easy/README.md) · [2D 与 2.5D 导入 Unity](demo/anger/README.md) · [技术方案](PLAN.md)

<details>
<summary>风铃 · 独立弹簧实验</summary>

<p align="center"><img src="demo/whale/chime.gif" alt="风铃 · 独立弹簧实验" width="360"></p>

打开[本地演示](lab/easy/index.html)，将风力降至零，拨动一次，观察铃身、铃舌和纸签分别需要多久停下来。

</details>

原创代码和文档采用 [MIT](LICENSE)。[演示角色及录屏](demo/whale/NOTICE.md)另有使用范围。仓库不分发 Easy、THA4 权重和 Cubism Core。使用前请核对 [THA4 模型的非商用条款](https://github.com/pkhungurn/talking-head-anime-4-demo#license)和 [Live2D 授权](https://www.live2d.com/zh-CHS/sdk/license/)。
