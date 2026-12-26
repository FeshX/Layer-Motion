<div align="center">

# See Through Studio

**레이어가 있는 일러스트로 만드는 2D 애니메이션, 3D 부조, Live2D 모델**

[English](README.md)　·　[简体中文](README.zh-CN.md)　·　[日本語](README.ja.md)　·　**한국어**

[v0.3.0 다운로드](https://github.com/FeshX/Layer-Motion/releases/tag/v0.3.0)　·　[플러그인 사양 · 중국어](lab/plugins/README.md)　·　[외부 라이선스 · 중국어](THIRD_PARTY.md)

</div>

<table>
<tr>
<td width="50%" align="center"><a href="demo/whale/idle.gif"><img src="demo/whale/idle.gif" width="100%" alt="01 · 2D 대기 동작"></a><br><b>01 · 2D 대기 동작</b><br>정면 자세를 유지하며 눈을 깜박이고 숨을 쉬고 머리카락을 움직입니다.</td>
<td width="50%" align="center"><a href="demo/whale/relief.gif"><img src="demo/whale/relief.gif" width="100%" alt="02 · 3D 부조"></a><br><b>02 · 3D 부조</b><br>텍스처를 입힌 곡면을 좌우로 돌려 봅니다.</td>
</tr>
<tr>
<td width="50%" align="center"><a href="demo/whale/native.gif"><img src="demo/whale/native.gif" width="100%" alt="03 · Live2D 표정과 시선"></a><br><b>03 · Live2D 표정과 시선</b><br>생성한 .moc3에서 고개와 입 모양이 변하는 모습을 담았습니다.</td>
<td width="50%" align="center"><a href="demo/whale/body.gif"><img src="demo/whale/body.gif" width="100%" alt="04 · 전신 시차"></a><br><b>04 · 전신 시차</b><br>머리카락, 앞치마, 고래 꼬리의 깊이 차이를 확인하세요.</td>
</tr>
</table>

네 개의 GIF는 모두 **고래 꼬리가 달린 캐릭터의 동일한 40개 레이어 원화**로 만들었습니다. 왼쪽은 로컬 Live2D 모델을, 오른쪽은 내장 WebGL 2 뷰어를 녹화한 화면입니다. 각각 6초마다 반복됩니다. 원화와 모델 파일은 공개 패키지에 포함하지 않았습니다.

## 시작하기

1. [릴리스 파일](https://github.com/FeshX/Layer-Motion/releases/tag/v0.3.0)의 압축을 풀고 브라우저에서 [lab/easy/index.html](lab/easy/index.html)을 열면 설치 없이 풍경을 흔들어 볼 수 있습니다.
2. 데스크톱 앱에는 Python 3.10 이상과 Tk가 필요합니다. Windows에서 [Start See Through Studio.cmd](Start%20See%20Through%20Studio.cmd)를 두 번 클릭하거나 `python lab/easy/studio.py` 를 실행하세요. 오른쪽 위 언어 메뉴는 기본적으로 시스템 설정을 따릅니다. 영어 또는 중국어 간체를 선택하면 기기에 저장됩니다.
3. `sheets` 에서 이미지 폴더를 여세요. 이미 레이어를 분리했다면 `relief` 에서 작업 폴더를 열고 **Preview** 를 누르세요.

| 플러그인 | 입력 | 결과 |
| --- | --- | --- |
| `sheets` | PNG, JPEG, WebP 이미지 폴더 | 파일 이름 검색과 배경 전환을 지원하는 이미지 목록 |
| `relief` | 압축하지 않은 8비트 RGB PSD와 `layers_manifest_<tag>.json` 이 들어 있는 Easy 작업 폴더 또는 `p1` 폴더 | 2D와 3D 미리 보기, 메시 표시, 정적 GLB 내보내기 |
| `easy` | 정면 일러스트 또는 서로 일치하는 PSD, 레이어 목록, 투명 원화 | 별도로 설치한 [EasyVtuberLive2D](https://github.com/yuyuyzl/EasyVtuberLive2D)로 레이어 검토, 모델 생성, VTube Studio 패키지 제작 |

**3D 표현 범위**　부위별로 깊이를 추정해 앞면을 곡면으로 구성합니다. 좌우로 각각 28°까지 회전할 수 있습니다. 내보낸 GLB는 정적 모델이며 뒷면 복원, 골격 애니메이션, VRM 리그는 포함하지 않습니다. Live2D는 별도의 2D 모델입니다. 공개 버전의 Easy는 검토용 정지 이미지를 표시합니다. 실시간 렌더러는 별도로 설정할 수 있습니다.

## 로컬 명령어

저장소 루트에서 예시 경로를 작업 폴더로 바꿔 실행하세요. 마지막 JSON 줄에 미리 보기 경로가 표시됩니다. 레이어 미리 보기 페이지에는 텍스처가 포함되므로 로컬에 보관하세요.

```sh
python lab/easy/run.py plugins
python lab/easy/run.py --plugin relief preview "D:/art/my-job"
python lab/easy/run.py --plugin sheets preview "D:/art/images"
```

Easy에는 호환 도구, 가중치, 런타임을 따로 준비해야 합니다. 기본 설정에서는 필요한 PNG를 직접 채웁니다. 종료 코드 `3` 은 이미지 입력 대기를 뜻합니다. [제작 과정 · 중국어](lab/easy/README.md) · [2D 및 2.5D Unity 연동 · 중국어](demo/anger/README.md) · [기술 설계 · 중국어](PLAN.md)

<details>
<summary>풍경의 스프링 시뮬레이션</summary>

<p align="center"><img src="demo/whale/chime.gif" alt="풍경의 스프링 시뮬레이션" width="360"></p>

[로컬 데모](lab/easy/index.html)에서 바람을 0으로 설정하고 풍경을 한 번 흔들어 보세요. 유리 몸체와 추, 종이띠가 서로 다른 속도로 멈춥니다.

</details>

직접 작성한 코드와 문서에는 [MIT](LICENSE)가 적용됩니다. [데모 캐릭터와 녹화 영상](demo/whale/NOTICE.md)은 별도 조건을 따릅니다. Easy, THA4 가중치, Cubism Core는 제공하지 않습니다. [THA4 모델의 비상업적 이용 조건](https://github.com/pkhungurn/talking-head-anime-4-demo#license)과 [Live2D 라이선스](https://www.live2d.com/ko/sdk/license/)를 확인하세요.
