<div align="center">

# See Through Studio

**レイヤー付きの立ち絵から、2D アニメーション、3D レリーフ、Live2D モデルを制作**

[English](README.md)　·　[简体中文](README.zh-CN.md)　·　**日本語**　·　[한국어](README.ko.md)

[v0.3.0 をダウンロード](https://github.com/FeshX/Layer-Motion/releases/tag/v0.3.0)　·　[プラグイン仕様（中国語）](lab/plugins/README.md)　·　[外部ライセンス（中国語）](THIRD_PARTY.md)

</div>

<table>
<tr>
<td width="50%" align="center"><a href="demo/whale/idle.gif"><img src="demo/whale/idle.gif" width="100%" alt="01 · 2D 待機モーション"></a><br><b>01 · 2D 待機モーション</b><br>正面を向いたまま、まばたきや呼吸、髪の揺れを表現。</td>
<td width="50%" align="center"><a href="demo/whale/relief.gif"><img src="demo/whale/relief.gif" width="100%" alt="02 · 3D レリーフ"></a><br><b>02 · 3D レリーフ</b><br>テクスチャを貼った曲面を左右から表示。</td>
</tr>
<tr>
<td width="50%" align="center"><a href="demo/whale/native.gif"><img src="demo/whale/native.gif" width="100%" alt="03 · Live2D の顔の動き"></a><br><b>03 · Live2D の顔の動き</b><br>生成した .moc3 で顔の向きや傾き、口の動きを確認。</td>
<td width="50%" align="center"><a href="demo/whale/body.gif"><img src="demo/whale/body.gif" width="100%" alt="04 · 全身の奥行き"></a><br><b>04 · 全身の奥行き</b><br>髪、エプロン、クジラの尾の位置関係に注目。</td>
</tr>
</table>

4 本の GIF はすべて、**クジラの尾を持つキャラクターの同じ 40 層の立ち絵**から制作しました。左列はローカルの Live2D モデル、右列は付属の WebGL 2 ビューアでの収録です。各 6 秒のループで、原画とモデル本体は同梱していません。

## 使い方

1. [リリース](https://github.com/FeshX/Layer-Motion/releases/tag/v0.3.0)を展開し、[lab/easy/index.html](lab/easy/index.html) をブラウザで開くと、インストールなしで風鈴を動かせます。
2. デスクトップ版には Python 3.10 以降と Tk が必要です。Windows では [Start See Through Studio.cmd](Start%20See%20Through%20Studio.cmd) をダブルクリックするか、`python lab/easy/studio.py` を実行します。右上の言語設定は初期状態で OS に従います。英語と簡体字中国語を選択でき、設定は端末に保存されます。
3. `sheets` で画像フォルダーを開きます。レイヤー付きの作業データがあれば、`relief` でそのフォルダーを開き、**Preview** を押します。

| プラグイン | 入力 | 出力 |
| --- | --- | --- |
| `sheets` | PNG、JPEG、WebP のフォルダー | 検索と背景切り替えができる画像一覧 |
| `relief` | 非圧縮の 8 ビット RGB PSD と `layers_manifest_<tag>.json` を含む Easy の作業フォルダーまたは `p1` | 2D と 3D のプレビュー、メッシュ表示、静止状態の GLB |
| `easy` | 正面の立ち絵、または対応する PSD、レイヤー情報、透過原画 | 別途用意した [EasyVtuberLive2D](https://github.com/yuyuyzl/EasyVtuberLive2D) でレイヤーを確認し、モデルを生成して VTube Studio 用にパッケージ化 |

**3D の範囲**　各パーツの役割から奥行きを推定し、正面の曲面を生成します。左右それぞれ 28° まで回転できます。書き出した GLB は静止モデルで、背面、ボーンアニメーション、VRM リグは含みません。Live2D は別の 2D モデルです。公開版の Easy は確認用の静止画を表示します。リアルタイム表示には別途レンダラーを設定してください。

## ローカルコマンド

リポジトリのルートで、パスを自分の作業フォルダーに置き換えて実行します。最後の JSON 行にプレビューの保存先が表示されます。レイヤープレビューにはテクスチャが埋め込まれるため、ローカルで管理してください。

```sh
python lab/easy/run.py plugins
python lab/easy/run.py --plugin relief preview "D:/art/my-job"
python lab/easy/run.py --plugin sheets preview "D:/art/images"
```

Easy には対応するツール、学習済みの重み、ランタイムが別途必要です。通常の立ち絵では PNG を手動で補います。終了コード `3` は画像の入力待ちです。[制作手順（中国語）](lab/easy/README.md) · [2D と 2.5D の Unity 連携（中国語）](demo/anger/README.md) · [設計資料（中国語）](PLAN.md)

<details>
<summary>風鈴のばねシミュレーション</summary>

<p align="center"><img src="demo/whale/chime.gif" alt="風鈴のばねシミュレーション" width="360"></p>

[デモ](lab/easy/index.html)で風をゼロにして風鈴を一度揺らすと、外側のガラス、舌、短冊がそれぞれ異なる速さで静止します。

</details>

独自のコードと文書には [MIT](LICENSE) を適用します。[デモのキャラクターと収録映像](demo/whale/NOTICE.md)は別扱いです。Easy、THA4 の重み、Cubism Core は同梱していません。[THA4 モデルの非商用条件](https://github.com/pkhungurn/talking-head-anime-4-demo#license)と [Live2D のライセンス](https://www.live2d.com/sdk/license/)をご確認ください。
