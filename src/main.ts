import './style.css';
import { attachGestures, Camera, type View } from './camera';
import { TIGER, type PanelInfo } from './data/panels';
import { SAMPLES, WORDS } from './data/samples';
import { layoutPanel, PANEL, paintingFromPixels, type Painting } from './layout';
import { WritingFlow } from './compose/flow';
import { browserShelf, LineStore } from './store';
import { TextLayer } from './textLayer';
import { loadFaceArt } from './wall/face';
import { HANDS } from './wall/ink';
import { loadArt, Wall } from './wall/wall';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

async function readPainting(url: string): Promise<Painting> {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
  return paintingFromPixels(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
}

async function loadFonts() {
  const text = [...SAMPLES.map(s => s.text), ...WORDS].join('');
  await Promise.all(HANDS.map(h => document.fonts.load(h.font.replace('#', '20'), text)));
}

/** Instead of an empty screen: what is wrong, what to do, and the picture and lines as an ordinary page. */
function showFallback(title: string, text: string, panel: PanelInfo) {
  document.documentElement.classList.add('no3d');
  $('app').removeAttribute('aria-busy');
  $('fallback-title').textContent = title; $('fallback-text').textContent = text;
  const img = $<HTMLImageElement>('fallback-picture'); img.src = panel.painting; img.alt = panel.alt;
  $('fallback-notes').replaceChildren(...SAMPLES.map(s => Object.assign(document.createElement('li'), { textContent: s.text })));
  $('retry').onclick = () => location.reload();
  $('fallback').hidden = false;
}

function has3d() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
}

async function start(panel: PanelInfo) {
  const stage = $('stage'), canvas = $<HTMLCanvasElement>('wall');
  const [painting, art, faceArt] = await Promise.all([
    readPainting(panel.grid), loadArt(import.meta.env.BASE_URL, panel.painting), loadFaceArt(import.meta.env.BASE_URL), loadFonts()]);

  const wall = new Wall(canvas, art);
  canvas.addEventListener('webglcontextlost', () => showFallback(
    '그림을 그리다 멈췄어요', '기기의 3D 기능이 잠깐 끊겼어요. 다시 열면 대부분 바로 보여요.', panel));

  const sheets = layoutPanel(painting, panel.seed);
  const written = wall.hang(sheets, SAMPLES.map(s => s.text), WORDS, panel.seed);
  const texts = new TextLayer($('texts'), $('notes'), $('picture'), $('status'), panel.title);
  texts.show(sheets, written, SAMPLES, panel.alt);

  const camera = new Camera({ x: 0, y: 0, w: PANEL.w, h: PANEL.h }, panel.start, innerWidth, innerHeight);
  const toggle = $<HTMLButtonElement>('toggle'), zoomIn = $<HTMLButtonElement>('in'), zoomOut = $<HTMLButtonElement>('out');
  let reading: View = camera.view, frame = 0, before = 0;

  // Draw only when something changed; an idle wall costs no battery.
  const draw = (now: number) => {
    frame = 0;
    const dt = Math.min(50, now - before); before = now;
    const flying = camera.tick(now, dt), busy = flow.tick(now, dt), moving = flying || busy;
    wall.render(camera.view, camera.far); texts.update(camera); flow.mine.update(camera);
    if (camera.far < 0.3) reading = camera.view;
    toggle.textContent = camera.far > 0.6 ? '글 읽기' : '그림 보기';
    zoomIn.disabled = camera.view.h <= camera.closestHeight * 1.001; zoomOut.disabled = camera.view.h >= camera.fitHeight * 0.999;
    if (moving) frame = requestAnimationFrame(draw);
  };
  const changed = () => { if (!frame) { before = performance.now(); frame = requestAnimationFrame(draw); } };
  const fly = (to: View, ms: number) => { camera.flyTo(to, calm.matches ? 0 : ms); changed(); };

  // what lies close to a spot, for describing it in words
  const neighbour = (x: number, y: number) => written.reduce<{ d: number; text?: string }>((best, w) => {
    const d = Math.hypot(sheets[w.sheet].x - x, sheets[w.sheet].y - y);
    return d < best.d ? { d, text: SAMPLES[w.line].text } : best;
  }, { d: Infinity }).text;
  const flow = new WritingFlow({
    stage, app: $('app'), camera, wall, art: faceArt, panel, painting, calm: () => calm.matches, fly, changed, neighbour,
    say: text => { $('say').textContent = text; },
  }, $('write'), new LineStore(browserShelf()));
  flow.onPinned(({ line, kept }) => flow.mine.show(line, undefined, kept ? '붙였어요. 이 한 줄은 이 브라우저에만 저장돼요.' : '붙였어요. 이 브라우저는 저장을 막아 두어서 지금만 보여요.'));

  attachGestures(stage, camera, changed, () => calm.matches);
  toggle.onclick = () => camera.far > 0.6 ? fly({ ...reading, h: camera.nearHeight }, 1600)
    : fly({ x: PANEL.w / 2, y: PANEL.h / 2, h: camera.fitHeight }, 2200);
  zoomIn.onclick = () => fly({ ...camera.view, h: camera.view.h / 1.6 }, 320);
  zoomOut.onclick = () => fly({ ...camera.view, h: camera.view.h * 1.6 }, 320);
  const fit = () => { camera.resize(innerWidth, innerHeight); wall.resize(innerWidth, innerHeight); changed(); };
  addEventListener('resize', fit);

  wall.resize(innerWidth, innerHeight); draw(performance.now());
  $('app').removeAttribute('aria-busy');
}

if (!has3d()) {
  showFallback('이 기기에서는 3D 벽을 볼 수 없어요',
    '브라우저를 최신으로 바꾸거나, 설정에서 하드웨어 가속을 켜거나, 다른 기기로 열어 보세요. 그림과 글은 아래에서 바로 볼 수 있어요.', TIGER);
} else {
  start(TIGER).catch(e => {
    console.error(e);
    showFallback('벽을 불러오지 못했어요', '인터넷 연결을 확인하고 다시 열어 주세요. 그림과 글은 아래에서도 볼 수 있어요.', TIGER);
  });
}
