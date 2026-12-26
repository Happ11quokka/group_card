# 배포

- 주소: https://saehae-hanjul.up.railway.app (로그인 없이 열림)
- Railway 프로젝트 `saehae-hanjul`, 서비스 `web`, 환경 `production`. 다른 Railway 프로젝트와 연결되어 있지 않다.
- 정적 페이지다. `Dockerfile`이 빌드하고 Caddy가 내보낸다. 서버에 저장하는 것은 없다.

## 다시 배포하기

```sh
npm test && npm run test:browser
railway link --project saehae-hanjul --service web --environment production   # 처음 한 번
railway up --ci -m "무엇을 바꿨는지"
```

GitHub에 올리는 것만으로는 배포되지 않는다. 문제가 생기면 Railway 화면의 Deployments에서 이전 배포를 골라 되돌린다.

## 알아둘 것

- 주소를 바꾸면 `.env.production`의 `VITE_SITE_URL`도 바꾼다. 카카오톡 등의 미리보기 이미지 주소에 쓰인다.
- 그림이 바뀌면 `tools/share-picture.mjs`로 미리보기 이미지(`public/share.jpg`)를 다시 만든다.
- `Caddyfile`의 `Content-Security-Policy`는 페이지가 다른 서버와 통신하지 못하게 막는다. 방문자의 글과 사진이 밖으로 나가지 않는다는 약속을 지키는 장치이므로 풀지 않는다.
- 캠페인을 시작할 때 `index.html`의 `noindex`를 지우면 검색에 나온다.
