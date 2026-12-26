# 사진 스티커에 쓰는 라이브러리와 모델

배경 지우기는 모두 방문자의 기기 안에서 돌아간다. 아래 파일은 우리 서버에서 내보내며, 방문자가 사진을 고를 때만 받는다.
모델은 내려받기 전에 이름, 출처, 용량, 라이선스를 확인하고 승인받았다(2026-12-26).

| 이름 | 쓰임 | 출처 | 용량 | 라이선스 |
|---|---|---|---|---|
| U-2-Net small (`src/photo/u2netp.onnx`) | 배경 지우기 | rembg 릴리스 v0.0.0 `u2netp.onnx`, 원저작 github.com/xuebinqin/U-2-Net | 4,574,861바이트 | 모델 Apache-2.0, 배포한 rembg MIT |
| onnxruntime-web 1.31.1 | 모델 실행 | npm, github.com/microsoft/onnxruntime | 14.8MB, 전송할 때 3.6MB | MIT |

- MD5: `u2netp.onnx` 8e83ca70e441ab06c318d82300c84806
- 모델의 내용은 바꾸지 않았다. Apache-2.0 전문은 `src/photo/LICENSE-U-2-Net.txt`에 있다.
- 배경 지우기 앞뒤의 계산(가장자리 맞추기, 흰 테두리)은 직접 작성했다.
- 쓰지 않기로 한 것: `@imgly/background-removal`(AGPL), BRIA RMBG(비상업용).
- 시험용 사진 `tests/browser/photos`는 직접 그린 강아지와 생성한 한옥 그림을 합친 것이다. 실제 사람이나 장소의 사진이 아니다.
