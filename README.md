<div align="center">

# See Through Studio

**2D animation, 3D relief and native Live2D from layered art**

**English**　·　[简体中文](README.zh-CN.md)　·　[日本語](README.ja.md)　·　[한국어](README.ko.md)

[Download v0.3.0](https://github.com/FeshX/Layer-Motion/releases/tag/v0.3.0)　·　[Plugin API · 中文](lab/plugins/README.md)　·　[Third-party licenses · 中文](THIRD_PARTY.md)

</div>

<table>
<tr>
<td width="50%" align="center"><a href="demo/whale/idle.gif"><img src="demo/whale/idle.gif" width="100%" alt="01 · 2D idle"></a><br><b>01 · 2D idle</b><br>A steady pose with blinks, breathing and drifting hair.</td>
<td width="50%" align="center"><a href="demo/whale/relief.gif"><img src="demo/whale/relief.gif" width="100%" alt="02 · 3D relief"></a><br><b>02 · 3D relief</b><br>The camera moves around curved, textured layers.</td>
</tr>
<tr>
<td width="50%" align="center"><a href="demo/whale/native.gif"><img src="demo/whale/native.gif" width="100%" alt="03 · Native Live2D"></a><br><b>03 · Native Live2D</b><br>The generated .moc3 turns, tilts and changes expression.</td>
<td width="50%" align="center"><a href="demo/whale/body.gif"><img src="demo/whale/body.gif" width="100%" alt="04 · Full-body orbit"></a><br><b>04 · Full-body orbit</b><br>Watch the hair, apron and whale tail shift in depth.</td>
</tr>
</table>

All four clips start with the same **40-layer whale-tail character**. The two left clips were recorded from a local Live2D model. The two right clips were recorded from the built-in WebGL 2 viewer. Each loop runs for six seconds. The original art and model files stay private.

## Try it locally

1. Unzip [the release](https://github.com/FeshX/Layer-Motion/releases/tag/v0.3.0). Open [lab/easy/index.html](lab/easy/index.html) in a browser for a wind chime you can drag, with no installation.
2. For the desktop, install Python 3.10+ with Tk. On Windows, double-click [Start See Through Studio.cmd](Start%20See%20Through%20Studio.cmd) or run `python lab/easy/studio.py`. The top-right language selector follows your system by default. Choose English or 简体中文 to save a local preference.
3. Choose a plugin. Start with `sheets` and a folder of images, or open your layered job with `relief` and click **Preview**.

| Plugin | Input | Result |
| --- | --- | --- |
| `sheets` | PNG, JPEG or WebP folder | Searchable contact sheet with alternate backgrounds |
| `relief` | Easy job or `p1` folder with an uncompressed 8-bit RGB PSD and `layers_manifest_<tag>.json` | Offline 2D/3D preview, mesh overlay and static GLB export |
| `easy` | Front portrait or matching PSD, manifest and transparent original | Optional [EasyVtuberLive2D](https://github.com/yuyuyzl/EasyVtuberLive2D) workflow for layer review, native model generation and VTube Studio packaging |

**What 3D means here.** The viewer estimates surface depth from each layer’s role. Drag up to 28° to either side. The GLB contains textured front surfaces at rest. There is no reconstructed back, skeletal animation or VRM rig. Live2D remains a separate 2D model format. The bundled Easy preview shows review images. Live rendering requires a separately configured renderer.

## Local commands

Run from the repository root with your own paths. The last JSON line contains the preview path. Pages generated from layered art contain embedded textures. Keep those pages private.

```sh
python lab/easy/run.py plugins
python lab/easy/run.py --plugin relief preview "D:/art/my-job"
python lab/easy/run.py --plugin sheets preview "D:/art/images"
```

The Easy adapter requires your own compatible tools, weights and runtime. Generic portraits use manual PNG completion by default. Exit code `3` means the workflow is waiting for images. [Production steps · 中文](lab/easy/README.md) · [Unity export for 2D and 2.5D · 中文](demo/anger/README.md) · [Technical plan · 中文](PLAN.md)

<details>
<summary>Wind chime · Independent spring motion</summary>

<p align="center"><img src="demo/whale/chime.gif" alt="Wind chime · Independent spring motion" width="360"></p>

Open [the local demo](lab/easy/index.html), set wind to zero and tap the bell. Watch the three parts settle at different speeds.

</details>

Original code and documentation use the [MIT license](LICENSE). [Demo artwork and recordings](demo/whale/NOTICE.md) have separate terms. Easy, THA4 weights and Cubism Core are not distributed here. Check [THA4’s non-commercial model terms](https://github.com/pkhungurn/talking-head-anime-4-demo#license) and [Live2D licensing](https://www.live2d.com/en/sdk/license/) before deployment.
