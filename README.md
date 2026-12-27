# 한 줄로 그리는 새해: 국민 참여형 온라인 롤링페이퍼

**관공서에서 바꾸고 싶은 점을 한 줄로 쓰면, 모두의 글이 모여 여섯 폭 새해 병풍이 됩니다.**
로그인 없이 40자만 쓰면 끝납니다. 가까이서는 글이고, 멀리서 보면 그림입니다. 한복 입은 붉은 양이 새해 아침의 한옥마을을 안내합니다.

> 🐏 **청년공공AX서포터즈 「국민 참여형 온라인 롤링페이퍼 제작 미션」 출품작 (2026. 12.)**
> 캠페인 주제 「내가 바꾸고 싶은 행정 불편 한 줄」 · 만든 사람 임동현

<p>
  <a href="https://saehae-hanjul.up.railway.app"><img src="https://img.shields.io/badge/%EC%9B%B9%ED%8E%98%EC%9D%B4%EC%A7%80-%EB%B0%94%EB%A1%9C%20%EC%97%B4%EA%B8%B0-A8321F?logo=googlechrome&logoColor=white" alt="웹페이지 바로 열기" /></a>
  <a href="https://saehae-hanjul.up.railway.app/demo/"><img src="https://img.shields.io/badge/%EB%8D%B0%EB%AA%A8-%EA%B8%80%EC%9D%B4%20%EA%B0%80%EB%93%9D%20%EC%B0%AC%20%EB%B3%91%ED%92%8D-1F4E9E" alt="글이 가득 찬 데모" /></a>
  <a href="https://github.com/Happ11quokka/group_card/releases/tag/art-originals"><img src="https://img.shields.io/badge/%EC%9B%90%EB%B3%B8%20%EA%B7%B8%EB%A6%BC-%EB%82%B4%EB%A0%A4%EB%B0%9B%EA%B8%B0-2F7A55?logo=github&logoColor=white" alt="원본 그림 내려받기" /></a>
</p>

[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![three.js](https://img.shields.io/badge/three.js-0.188-000000?logo=threedotjs&logoColor=white)](https://threejs.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Node.js](https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Hono](https://img.shields.io/badge/Hono-5-E36002?logo=hono&logoColor=white)](https://hono.dev)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Railway-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Playwright](https://img.shields.io/badge/Playwright-597%20passed-2EAD33)](https://playwright.dev)
[![Claude Code](https://img.shields.io/badge/Claude%20Code-%EC%BD%94%EB%93%9C-D97757?logo=claude&logoColor=white)](https://claude.com/claude-code)
[![Dreamina](https://img.shields.io/badge/Dreamina-%EA%B7%B8%EB%A6%BC%20%C2%B7%20%EC%98%81%EC%83%81%20%C2%B7%20%EC%86%8C%EB%A6%AC-111111)](https://dreamina.capcut.com)

<img src="docs/assets/readme/01-cover.jpg" alt="해 뜨는 새해 아침의 한옥 대문. 한 줄로 그리는 새해, 임금 뒤에 서던 병풍을 국민의 한 줄로 다시 그립니다" width="100%" />

## Demo

<img src="docs/assets/readme/02-reveal.gif" alt="종이에 적힌 글에서 물러나자 호랑이 그림이 되고, 더 물러나자 여섯 폭 병풍이 펼쳐지는 장면" width="100%" />

글을 읽던 자리에서 물러나면 종이들이 호랑이가 되고, 더 물러나면 여섯 폭 병풍이 펼쳐집니다.

| 화면 | 주소 | 내용 |
|---|---|---|
| 첫 화면 | <https://saehae-hanjul.up.railway.app> | 해 뜨는 한옥 대문. 가장 큰 버튼이 "바로 한 줄 쓰기" |
| 바로 한 줄 쓰기 | [/write/](https://saehae-hanjul.up.railway.app/write/) | 3D 없는 큰 글씨 화면. 쓰기, 내 글 지우기, 모든 글 찾기 |
| 함께 쓰는 병풍 | [/wall/](https://saehae-hanjul.up.railway.app/wall/) | 방문자가 쓴 진짜 글만 붙는 병풍 |
| 한옥마을 | [/village/](https://saehae-hanjul.up.railway.app/village/) | 붉은 양과 걷는 대문, 마당, 사랑방 |
| 의견을 내서 바뀐 일 | [/changes/](https://saehae-hanjul.up.railway.app/changes/) | 국민 의견으로 실제 바뀐 행정 사례와 출처 |
| 데모 | [/demo/](https://saehae-hanjul.up.railway.app/demo/) | 글이 가득 찼을 때의 모습 |

> 위 장면과 데모에 붙은 글은 모두 지어낸 예시입니다. 개인이 만든 작품이며, 정부나 공공기관이 운영하거나 민원을 접수하는 곳이 아닙니다.

## Problem: 한 줄이면 될 말이 사라집니다

관공서에서 불편한 일을 겪어도 나만 그런가 하고 넘어갈 때가 많습니다. 의견을 내려면 로그인부터 하고 양식을 채워야 합니다. 어렵게 남겨도 그 말이 어디로 갔는지 보이지 않습니다.

| 불편 | 접근 방향 |
|---|---|
| 의견을 내는 절차가 길다 | 로그인 없이 한 줄만 쓴다 |
| 내 글이 어떻게 됐는지 모른다 | 내 글이 붙은 자리를 그림에서 바로 찾는다 |
| 글쓰기가 부담스럽다 | 다른 사람의 글에 "나도요"만 눌러도 된다 |
| 말해도 안 바뀔 것 같다 | 의견으로 실제 바뀐 사례를 출처와 함께 보여 준다 |

## Solution: 글이 모여 병풍이 됩니다

<img src="docs/assets/readme/03-zoom.jpg" alt="가까이서 보면 한 줄씩 적은 종이, 물러나면 호랑이 한 폭, 더 물러나면 여섯 폭 병풍" width="100%" />

병풍 한 벌은 종이 2,386장이고, 그중 738장에 글이 하나씩 적힙니다. 글이 없어도 빈 한지가 그림을 이루고 있어 첫날에도 허전하지 않습니다. 한 벌이 다 차면 다음 병풍이 펼쳐집니다.

| | 보통의 온라인 롤링페이퍼 | 한 줄로 그리는 새해 |
|---|---|---|
| 글이 모이면 | 카드가 차례로 쌓인다 | **종이마다 자리가 있어 여섯 폭 그림이 된다** |
| 글이 적을 때 | 화면이 비어 보인다 | **빈 한지가 그림을 이룬다** |
| 참여하는 방법 | 글쓰기 | **구경, 나도요, 한 줄 쓰기, 이어 쓰기** |
| 쓰고 난 뒤 | 읽고 끝난다 | **바뀐 사례와 정부 제안 창구를 안내한다** |

## Design Intent: 임금 뒤에 서던 병풍을 국민의 한 줄로

<img src="docs/assets/readme/04-six.jpg" alt="시작 해돋이, 말하기 까치와 호랑이, 함께하기 붉은 양, 모으기 복주머니, 떠나보내기 방패연, 이어지기 매화와 달항아리" width="100%" />

첫 폭은 조선 시대에 임금의 자리 뒤에 두던 [일월오봉도](https://encykorea.aks.ac.kr/Article/E0047296)에서 가져왔습니다. 그 자리를 이제 국민의 한 줄이 채웁니다. 왼쪽부터 읽으면 불편 한 줄이 변화로 이어지는 이야기가 됩니다. 바탕이 된 풍습은 전통이고, 이렇게 이은 풀이는 이 작품의 것입니다.

| 설계 의도 | 무엇을 했나 |
|---|---|
| **한 줄로 끝나게** | 첫 화면에서 가장 큰 버튼이 글쓰기다. 종류를 고르거나 꾸미는 일은 하고 싶은 사람만 한다 |
| **결과가 보이게** | 글마다 자리 하나를 서버가 정하고, 언제 다시 와도 같은 자리에 있다 |
| **겨루지 않게** | 인기 순위를 두지 않는다. 공감은 숫자 대신 마을의 청사초롱으로 켜진다 |
| **우리 그림으로** | 한지, 오방색, 색동, 네모난 청사초롱, 한옥. 2027년의 띠인 붉은 양이 길을 안내한다 |

## Features

### 쓰고, 꾸미고, 찾기

<img src="docs/assets/readme/05-flow.jpg" alt="한 줄 쓰기, 꾸미기, 병풍에서 찾기" width="100%" />

### 걸어 들어가는 한옥마을

<img src="docs/assets/readme/06-village.gif" alt="붉은 양이 대문을 지나 병풍이 있는 마당으로, 다시 사랑방으로 걸어가는 장면" width="100%" />

<table>
  <tr>
    <td width="50%"><img src="docs/assets/readme/07-lanterns.jpg" alt="마당의 병풍 위에 청사초롱 일곱 개가 켜져 있다" width="100%" /><br /><b>공감하면 켜지는 청사초롱</b><br />"나도요" 하나마다 마당에 초롱이 켜집니다. (예시 화면)</td>
    <td width="50%"><img src="docs/assets/readme/08-changes.jpg" alt="사랑방 벽에 국민 의견으로 바뀐 사례 세 건이 걸려 있다" width="100%" /><br /><b>의견을 내서 바뀐 일</b><br />행정안전부 보도자료에서 찾은 사례 세 건을 걸었습니다.</td>
  </tr>
</table>

### 주요 기능

| # | 기능 | 하는 일 |
|---|---|---|
| 01 | **쉬운 글쓰기** | 3D 없이 큰 글씨로 쓴다. 쓰던 글은 새로고침해도 남고, 연결이 끊겨도 같은 글이 두 번 붙지 않는다 |
| 02 | **꾸미기** | 종이색, 전통 스티커, 엽서(120자). 사진 스티커의 배경은 기기 안에서 지우고 서버로 보내지 않는다 |
| 03 | **이어 쓰기** | 다른 사람의 글에 이어 쓰면 두 종이가 붉은 실로 이어진다 |
| 04 | **찾기** | 낱말, #주제, 불편·제안·바람으로 모든 글을 찾는다 |
| 05 | **자동 검사** | 전화번호, 이메일, 주민등록번호 형태와 욕설을 붙기 전에 막고 고칠 곳을 알려 준다 |
| 06 | **신고와 관리 화면** | 신고된 글은 바로 가린다. 운영자는 글을 숨기고, 글 받기를 멈추고, 마감일을 바꾼다 |
| 07 | **정부 창구 연결** | 원하는 사람은 자기 글을 복사해 정부혁신 국민제안으로 간다. 저절로 접수되지 않는다고 함께 알린다 |

## Architecture

```mermaid
flowchart LR
  V([방문자]) --> G["/ 한옥 대문"]
  G --> W["/write/ 쉬운 글쓰기"]
  G --> M["/village/ 한옥마을"]
  G --> D["/demo/ 예시 글"]
  M --> P["/wall/ 함께 쓰는 병풍"]
  W --> P
  W & P -- "/api/lines" --> C{"자동 검사"}
  C -- "고칠 곳 안내" --> W
  C -- "통과" --> L["자리 배정<br/>server/lines.ts"]
  L --> DB[("PostgreSQL")]
  A([운영자]) --> AD["/admin/"] --> L
```

서버 하나(Node.js + Hono)가 페이지와 API를 함께 내보냅니다. 화면은 프레임워크 없이 TypeScript와 three.js로 만들었습니다.

| 부분 | 하는 일 | 어디에 |
|---|---|---|
| **병풍** | 그림을 종이로 나누고, 거리에 따라 글과 그림을 바꿔 그린다 | `src/wall/`, `src/layout.ts`, `src/together/` |
| **마을** | 길 찾기, 양의 걸음, 청사초롱 | `src/village/` |
| **글쓰기와 관리** | 3D 없는 화면 | `src/write/`, `src/admin/` |
| **검사** | 페이지와 서버가 같은 규칙을 쓴다 | `src/shared/check.ts`, `src/safety/` |
| **서버** | 글, 자리, 나도요, 신고, 횟수 제한 | `server/` |

## Key Results

| 지표 | 값 | 근거 |
|---|---|---|
| 브라우저 테스트 | **597개 통과**, 실패 0 (51개 건너뜀) | `2e9b148`, PC와 휴대폰 크기의 Chrome |
| 계산 테스트 | **420개 통과** | `tests/layout/` |
| 처음 받는 용량 | 첫 화면 0.7MB · 글쓰기 0.6MB · 마을 1.4MB · 병풍 2.7MB | 2026. 12. 27. 운영 주소에서 측정 |
| 글자와 버튼 | 본문 17px 이상, 대비 4.5:1 이상, 누르는 곳 44px 이상 | 데모를 뺀 페이지, `tests/browser/` |
| 창 크기 | 폭 280px과 글자 200%에서도 넘치지 않음 | `tests/browser/` |

접근성은 스스로 점검한 결과이고 인증을 받지 않았습니다. 실제 화면 낭독기로 확인하는 일이 남아 있습니다.

## Privacy

- 이름과 연락처를 받지 않습니다. 광고나 방문 통계 도구도 쓰지 않습니다.
- 글을 지울 때 쓰는 열쇠와 기기 번호는 원래 값을 알 수 없게 바꿔서만 저장합니다.
- 내가 쓴 글은 언제든 지울 수 있고, 모인 글은 늦어도 2027년 12월 31일까지 모두 지웁니다.
- 자세한 내용은 웹페이지의 [개인정보 안내](https://saehae-hanjul.up.railway.app/privacy/)에 있습니다.

## Getting Started

```bash
git clone https://github.com/Happ11quokka/group_card.git
cd group_card
npm ci
npm run dev              # 데이터베이스를 따로 설치하지 않아도 됩니다 (.data/에 저장)
```

```bash
npm test                 # 계산 테스트
npm run test:browser     # 브라우저 테스트. Google Chrome이 필요합니다
npm run build            # dist/ 페이지, dist-server/ 서버
```

운영 서버에는 `DATABASE_URL`, `SECRET`, `ADMIN_PASSWORD`, `CONTACT`, `STORED_IN`이 필요합니다. 비밀값은 저장소에 두지 않습니다. 설명은 [`docs/phase2.md`](docs/phase2.md)의 환경 변수 표에 있습니다.

## Repository

```text
index.html  write/  wall/  village/  changes/  demo/  privacy/  admin/    페이지마다 폴더 하나
src/              화면 코드 (병풍, 마을, 글쓰기, 검사)
server/           API와 데이터베이스
public/           웹에 내보내는 그림, 영상, 소리
assets-src/       그림을 만든 지시문(prompts/)과 웹용으로 다듬는 도구
tests/            계산 테스트(layout/)와 브라우저 테스트(browser/)
docs/             설계, 배포, 운영, 라이선스
```

| 문서 | 내용 |
|---|---|
| [`docs/phase2.md`](docs/phase2.md) | 정한 것, 구조, 페이지와 API를 더하는 법 |
| [`docs/operating.md`](docs/operating.md) | 글을 받는 동안 할 일, 기관에 넘길 때 |
| [`docs/deploy.md`](docs/deploy.md) | 배포와 되돌리기 |
| [`docs/licenses.md`](docs/licenses.md) | 글꼴, 라이브러리, AI로 만든 것의 목록 |
| [이슈 #17](https://github.com/Happ11quokka/group_card/issues/17) | 2단계 명세 |

## Credits & License

- **그림, 영상, 음악, 효과음, 예시 글**은 생성형 AI로 만들었습니다. 지시문은 [`assets-src/prompts/`](assets-src/prompts/), 원본 파일은 [릴리스](https://github.com/Happ11quokka/group_card/releases/tag/art-originals)에 있습니다.
- **글꼴**은 고운바탕, 나눔손글씨 펜, 개구(SIL OFL 1.1)입니다. 라이브러리와 배경 지우기 모델의 라이선스는 [`docs/licenses.md`](docs/licenses.md)에 적었습니다.
- 이 저장소의 코드와 그림에는 아직 공개 라이선스를 정하지 않았습니다. 쓰고 싶으시면 이슈로 물어봐 주세요.
