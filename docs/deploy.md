# 배포

> **지금 운영 주소에는 1단계(마지막 커밋 `e706cf5`)가 올라가 있고, 아래는 그 배포의 기록이다.** `village` 브랜치는 Postgres와 `SECRET`이 필요한 서버라서(`docs/phase2.md`) 이 순서로 운영 서비스에 올리면 안 된다. 테스트 주소는 #20, 교체는 #31에서 정한다.
>
> `village`의 `tools/alive.mjs`는 새 서버를 점검한다. 지금 운영 주소는 1단계의 점검 도구로 본다:
> `mkdir 빈폴더 && git archive e706cf5 tools/alive.mjs public | tar -x -C 빈폴더 && node 빈폴더/tools/alive.mjs`

- 주소: https://saehae-hanjul.up.railway.app (로그인 없이 열림)
- Railway 프로젝트 `saehae-hanjul`, 서비스 `web`, 환경 `production`. 다른 Railway 프로젝트와 연결되어 있지 않다.
- 1단계는 정적 페이지다. `Dockerfile`이 빌드하고 Caddy가 내보낸다. 서버에 저장하는 것은 없다. `village`부터는 Node 서버(`server/`)가 내보낸다.

## 테스트 주소

진행 상황을 휴대폰으로 보는 곳이다. 운영과 다른 Railway 프로젝트(`saehae-hanjul-test`)라서 여기서 무엇을 해도 운영 주소는 바뀌지 않는다.

- 주소: https://web-production-16617a05.up.railway.app (`SEARCHABLE`을 넣지 않아서 검색에 나오지 않음)
- 서비스 `web`과 `Postgres`를 싱가포르(`asia-southeast1`)에 두었다. 한국에서 가장 가까운 지역이다.
- 올리기: `tools/deploy-test.sh` (커밋한 것만, 기본은 `village` 브랜치). 다시 올려도 글은 남는다.
- 되돌리기: Railway 화면에서 `saehae-hanjul-test` → `web` → Deployments → 이전 배포의 메뉴 → Rollback. 또는 `tools/deploy-test.sh <이전 커밋>`.
- 설정은 Railway의 `web` → Variables에만 있다. `SECRET`과 `DATABASE_URL`은 들어 있다. 아래 셋이 없으면 읽기만 된다.
  - `ADMIN_PASSWORD`: 제작자가 직접 넣는다. 길게 정한다.
  - `CONTACT`: 개인정보 안내에 적을 전용 메일 주소.
  - `STORED_IN`: 글을 두는 지역. 볼륨이 정말 그 지역에 있는지 확인하고 적는다.

## 운영 주소를 2단계로 교체하기 (#31)

**제작자가 테스트 주소를 휴대폰으로 확인하고 승인한 뒤에만 한다.** 주소는 그대로이고, 문제가 생기면 1단계 배포로 되돌린다.

1. 운영 프로젝트 `saehae-hanjul`에 Postgres를 더하고 `web`과 함께 싱가포르에 둔다. **볼륨의 지역이 바뀐 것까지** 확인한다(테스트에서는 몇 시간 걸렸다).
2. `web`의 Variables: `DATABASE_URL`, 새 `SECRET`(테스트 것을 쓰지 않는다), `STORED_IN=싱가포르`, `CONTACT`. `ADMIN_PASSWORD`는 제작자가 직접 넣는다. 검색에 나오게 하려면 `SEARCHABLE=1`.
3. `village`의 커밋을 `tools/deploy-test.sh`와 같은 방식으로(깃에서 꺼낸 빈 폴더, 프로젝트 번호로 지정) 운영 `web`에 올린다. `.env.production`은 이미 운영 주소다.
4. `node tools/alive.mjs`로 확인한다. `/api/state`가 `"open":true`이고, 서버 기록에 `no address in X-Real-IP`가 없어야 한다.
5. 글 하나를 써서 승인하고, 다른 기기에서 보이는지 본 뒤 지운다.
6. **되돌리기:** Railway의 `web` → Deployments에서 1단계(`e706cf5`) 배포를 골라 Rollback. 1단계는 데이터베이스를 쓰지 않아서 그대로 돈다. 받은 글은 데이터베이스에 남는다.

## 다시 배포하기 (운영, 1단계의 기록)

```sh
npm test && npm run test:browser          # 브라우저 검사는 3분쯤 걸린다. Google Chrome이 설치되어 있어야 한다
railway link --project saehae-hanjul --service web --environment production   # 처음 한 번
railway up --ci -m "무엇을 바꿨는지"
node tools/alive.mjs                       # 다 나왔는지 확인
```

GitHub에 올리는 것만으로는 배포되지 않는다. 문제가 생기면 Railway 화면의 Deployments에서 이전 배포를 골라 되돌린다.

## 심사가 끝날 때까지 열려 있는지 확인하기

결과 안내가 2027년 1월 중순이므로 그때까지 확인한다.

```sh
node tools/alive.mjs        # 패키지 설치 없이 실행된다
```

로그인하지 않은 방문자처럼 페이지와 글꼴, 그림, 영상, 소리, 사진 스티커용 모델까지 받아 본다. `ok`가 나오면 정상이고, 빠진 것이 있으면 `NOT OK`와 이유를 적고 종료 코드 1로 끝난다.

- **언제:** 다시 배포한 직후, 제출 메일을 보내기 직전, 그 뒤로는 결과가 나올 때까지 하루 한 번.
- **사람 눈으로도 한 번:** 제출 직전에 로그인하지 않은 휴대폰(와이파이를 끄고)과 PC의 시크릿 창에서 주소를 연다.
- **페이지가 내려갈 수 있는 경우는 셋이다.**
  1. Railway 사용량이 한도에 닿을 때. 하드 리밋은 작업 공간 전체에 걸리므로 다른 프로젝트가 많이 써도 이 페이지까지 내려간다. Railway 화면의 Usage에서 요금제, 남은 크레딧, 하드 리밋을 확인하고, 메일 알림(soft limit)을 하드 리밋보다 낮게 걸어 둔다. 무료 체험 크레딧이 끝나도 멈춘다.
  2. 결제 수단이 막히거나 계정, 프로젝트, 서비스, 도메인을 지우거나 이름을 바꿀 때. 심사가 끝날 때까지 건드리지 않는다.
  3. 새 배포가 잘못됐을 때. 심사 기간에는 배포하지 않는 것이 가장 안전하다. 꼭 해야 하면 배포 직후 `tools/alive.mjs`를 돌리고, 이상하면 이전 배포로 되돌린다.
- 서비스는 잠들기(App Sleeping) 설정 없이 복제본 1개로 돌고 있다(2026-12-26 확인). 이 설정을 켜지 않는다.
- 자리를 비워도 알림을 받고 싶으면 외부 감시 서비스에 주소를 등록한다. 가입이 필요하므로 제작자가 정한다.

## 알아둘 것

- 주소를 바꾸면 `.env.production`의 `VITE_SITE_URL`도 바꾼다. 카카오톡 등의 미리보기 이미지 주소에 쓰인다.
- 첫 화면이나 병풍 그림이 바뀌면 `tools/share-picture.mjs`로 미리보기 이미지를 다시 만든다. `public/share-gate.jpg`는 첫 화면, `public/share.jpg`는 데모의 것이다.
- `Content-Security-Policy`(1단계는 `Caddyfile`, `village`는 `server/headers.ts`)는 페이지가 다른 서버와 통신하지 못하게 막는다. 방문자의 글과 사진이 다른 곳으로 나가지 않는다는 약속을 지키는 장치이므로 풀지 않는다.
- 검색에 나올지는 서버의 설정 `SEARCHABLE`이 정한다(`docs/phase2.md`의 환경 변수). 정하지 않으면 나오지 않는다. 공개 페이지를 검색에 나오게 하려면 운영 서비스에만 `SEARCHABLE=1`을 넣는다. 테스트 주소에는 넣지 않는다. 다시 빌드하지 않아도 되지만 서버는 다시 시작한다. 1단계의 페이지는 HTML 안의 `noindex`로 막혀 있다.
- 라이브러리, 글꼴, 모델을 바꾸면 `docs/licenses.md`를 고치고 `node tools/licenses.mjs`를 실행한다.
