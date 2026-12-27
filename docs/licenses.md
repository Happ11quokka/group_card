# 라이선스 목록

방문자가 보는 목록과 라이선스 전문은 `public/licenses.html`에 있다(페이지의 ‘작품 안내’에서 열린다).
의존 패키지를 바꾸면 `node tools/licenses.mjs`를 다시 실행한다. 목록에 빠진 패키지가 있으면 그 자리에서 멈춘다.

## 페이지가 내보내는 것

| 이름 | 쓰임 | 출처 | 라이선스 |
|---|---|---|---|
| 고운바탕 (Gowun Batang) 6.0.0 | 화면 글꼴 | npm `@fontsource/gowun-batang` | SIL OFL 1.1 |
| 나눔손글씨 펜 (Nanum Pen Script) 6.0.0 | 손글씨 | npm `@fontsource/nanum-pen-script` | SIL OFL 1.1 |
| 개구 (Gaegu) 6.0.0 | 손글씨 | npm `@fontsource/gaegu` | SIL OFL 1.1 |
| three.js 0.188.0 | 벽 그리기 | npm `three` | MIT |
| es-hangul 2.4.0 | 주제 추천(자모 나누기) | npm `es-hangul`, 토스 | MIT |
| korcen 1.0.1 | 욕설 찾기 | npm `korcen` | Apache-2.0 |
| onnxruntime-web 1.31.1 | 배경 지우기 모델 실행. 14.8MB, 전송할 때 3.6MB | npm `onnxruntime-web` | MIT |
| U-2-Net small, `src/photo/u2netp.onnx` | 배경 지우기 모델. 4,574,861바이트 | rembg 릴리스 v0.0.0, 원저작 github.com/xuebinqin/U-2-Net | 모델 Apache-2.0, 배포한 rembg MIT |

- 글꼴은 재배포할 수 있다. 단독으로 팔 수는 없고, 파일을 고치면 예약된 이름(Nanum 등)을 쓸 수 없다. 우리는 고치지 않았다.
- 이모지 스티커는 방문자 기기의 글꼴로 그린다. 우리가 내보내는 파일이 아니다.
- 빌드와 테스트에만 쓰는 것(vite, typescript, vitest, playwright, pngjs, PGlite)은 페이지에도 서버에도 들어가지 않는다. 모두 `package.json`에 있고 MIT, Apache-2.0, BSD 계열이다.

## 서버에서만 쓰는 것

방문자에게 내보내지 않으므로 `public/licenses.html`에는 없다. 새로 넣으면 여기와 `tools/licenses.mjs`의 `SERVER`에 적는다.

| 이름 | 쓰임 | 출처 | 라이선스 |
|---|---|---|---|
| Hono 5.0.6 | 주소 나누기와 응답 | npm `hono` | MIT |
| Hono Node 서버 2.2.0 | Hono를 Node에서 실행 | npm `@hono/node-server` | MIT |
| node-postgres 8.23.1 | Postgres 연결 | npm `pg` | MIT |

## 사진 배경 지우기

모두 방문자의 기기 안에서 돌아간다. 모델과 실행기는 우리 서버에서 내보내며, 방문자가 사진을 고를 때만 받는다.
모델은 내려받기 전에 이름, 출처, 용량, 라이선스를 확인하고 승인받았다(2026-12-26).

- MD5: `u2netp.onnx` 8e83ca70e441ab06c318d82300c84806
- 모델의 내용은 바꾸지 않았다. Apache-2.0 전문은 `src/photo/LICENSE-U-2-Net.txt`에 있다.
- 배경 지우기 앞뒤의 계산(가장자리 맞추기, 흰 테두리)은 직접 작성했다.
- 쓰지 않기로 한 것: `@imgly/background-removal`(AGPL), BRIA RMBG(비상업용), silueta(라이선스 표시 없음).
- 시험용 사진 `tests/browser/photos`는 직접 그린 강아지와 생성한 한옥 그림을 합친 것이다. 실제 사람이나 장소의 사진이 아니다.

## 생성형 AI로 만든 것

Dreamina(글로벌)에서 만들었다. 지시문은 `assets-src/prompts/`, 웹용으로 다듬는 과정은 `assets-src/pack*.py`에 있다. 외부 이미지나 음원은 쓰지 않았다.
벽의 예시 글과 답글, 두루마리의 이어쓰기 글(`src/data/samples.txt`, `answers.txt`, `scrolls.txt`)도 생성형 AI로 썼다. 모두 지어낸 것이고 실제 민원이 아니다.

| 만든 것 | 모델 |
|---|---|
| 밑그림 여섯 장, 스티커, 낙관과 도장, 두루마리 그림 | dreamina_gpt_image_2_6_sunburst |
| 종이, 비단, 압정, 엽서의 우표와 띠, 두루마리 틀 같은 재료 | seedream_5.5 |
| 첫 화면의 한옥 대문과 청사초롱 | seedream_5.5 |
| 여섯 폭의 움직임, 문이 열리는 장면 | seedance_2.6_flash |
| 음악과 효과음 | seedaudio_1.5 |
| 마을의 그림: 붉은 양, 소나무, 장독, 문짝, 창, 담, 하늘(`public/village`) | seedream_5.5 |

원본 파일은 용량이 커서 저장소 대신 릴리스 `art-originals`에 있다(https://github.com/Happ11quokka/group_card/releases/tag/art-originals). 풀어서 `assets-src/raw`에 두면 `assets-src/pack*.py`가 쓴다.
생성물의 이용 범위는 Dreamina 약관을 따른다. 공식 캠페인으로 넘기기 전에 제작자 계정의 약관을 한 번 더 확인한다.
