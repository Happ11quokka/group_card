// Writes public/licenses.html: everything the page delivers that others have made, with the full licence texts that have to go
// along with it. Run it again after changing a dependency. usage: node tools/licenses.mjs
// What only the server uses never reaches a visitor; it is named in docs/licenses.md.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const info = name => JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'));
const text = name => readFileSync(`node_modules/${name}/LICENSE`, 'utf8');
const mit = who => text('es-hangul').replace(/Copyright \(c\) .*/, `Copyright (c) ${who}`);
const apache = readFileSync('src/photo/LICENSE-U-2-Net.txt', 'utf8');
// [what, name, version, licence, home, licence text]
const ALL = [
  ['글꼴', '고운바탕 (Gowun Batang)', '@fontsource/gowun-batang', 'SIL OFL 1.1', 'github.com/yangheeryu/Gowun-Batang'],
  ['글꼴', '나눔손글씨 펜 (Nanum Pen Script)', '@fontsource/nanum-pen-script', 'SIL OFL 1.1', 'fonts.google.com/specimen/Nanum+Pen+Script'],
  ['글꼴', '개구 (Gaegu)', '@fontsource/gaegu', 'SIL OFL 1.1', 'fonts.google.com/specimen/Gaegu'],
  ['벽 그리기', 'three.js', 'three', 'MIT', 'github.com/mrdoob/three.js'],
  ['한글 자모 나누기', 'es-hangul', 'es-hangul', 'MIT', 'github.com/toss/es-hangul'],
  ['욕설 찾기', 'korcen', 'korcen', 'Apache-2.0', 'github.com/Tanat05/korcen.ts'],
  ['모델 실행', 'ONNX Runtime Web', 'onnxruntime-web', 'MIT', 'github.com/microsoft/onnxruntime', mit('Microsoft Corporation')],
  ['배경 지우기 모델', 'U-2-Net small (u2netp.onnx)', '', 'Apache-2.0', 'github.com/xuebinqin/U-2-Net', apache],
  ['모델 파일 배포', 'rembg (v0.0.0에 실린 모델 파일)', '', 'MIT', 'github.com/danielgatis/rembg', mit('2020 Daniel Gatis')],
];
const SERVER = ['hono', '@hono/node-server', 'pg'];
const shipped = new Set(Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies)), listed = new Set([...ALL.map(a => a[2]), ...SERVER]);
const missing = [...shipped].filter(n => !listed.has(n)); if (missing.length) throw new Error(`not in the list: ${missing}`);
const safe = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rows = ALL.map(([use, name, pack, licence, home, own]) => {
  const words = own ?? (existsSync(`node_modules/${pack}/LICENSE`) ? text(pack) : ''); if (!words) throw new Error(`no licence text: ${name}`);
  return `<li><h2>${name}${pack ? ` <small>${info(pack).version}</small>` : ''}</h2><p>${use} · ${licence} · <a href="https://${home}">${home}</a></p><details><summary>라이선스 전문</summary><pre lang="en">${safe(words.trim())}</pre></details></li>`;
});
writeFileSync('public/licenses.html', `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>라이선스 | 한 줄로 그리는 새해</title><link rel="icon" type="image/png" href="/icon.png">
<style>
body { margin: 0 auto; max-width: 48rem; padding: 1.75rem 1.25rem 3.75rem; background: #f6efe0; color: #2a2428; font: 1.0625rem/1.6 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; word-break: keep-all; overflow-wrap: anywhere; }
h1 { font-size: 1.5rem; line-height: 1.35; } h2 { margin: 0; font-size: 1.125rem; } small { font-size: 1rem; font-weight: 400; } ul { list-style: none; padding: 0; } li { padding: .875rem 0; border-top: 1px solid #2a242833; } p { margin: .25rem 0; }
a, summary { display: inline-flex; align-items: center; min-height: 2.75rem; color: #8c2213; text-decoration: underline; text-underline-offset: 4px; } summary { color: inherit; cursor: pointer; } :is(a, summary):focus-visible { outline: 3px solid #2a2428; outline-offset: 2px; }
pre { white-space: pre-wrap; font: .875rem/1.5 ui-monospace, monospace; }
</style>
</head>
<body>
<main>
<p><a href="/">한 줄로 그리는 새해로 돌아가기</a></p>
<h1>글꼴, 라이브러리, 모델 라이선스</h1>
<p>글꼴 파일은 고치지 않고 이 서버에서 직접 내보내요. 사진 배경을 지우는 모델도 방문자의 기기 안에서만 돌아가요.</p>
<p>그림, 영상, 스티커, 도장, 종이와 압정, 두루마리, 음악과 효과음, 예시 글은 생성형 AI로 만들었어요.</p>
<ul>
${rows.join('\n')}
</ul>
</main>
</body>
</html>
`);
console.log(`${ALL.length} entries`);
