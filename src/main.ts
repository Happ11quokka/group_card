import './style.css';
import { About } from './about';
import { Calm } from './calm';
import { attachGestures, Camera, type Inset, type View } from './camera';
import { WritingFlow } from './compose/flow';
import type { Scene } from './compose/scene';
import { absent, FILM, FIRST, PANELS } from './data/panels';
import { LINES, onWall, SEATS } from './data/answers';
import { SAMPLES, WORDS } from './data/samples';
import { threadOf, TOPICS } from './data/scrolls';
import { Lamp } from './lamp';
import { layoutPanel, paintingFromPixels, type Painting } from './layout';
import { Intro } from './intro';
import { Motion } from './motion';
import { litOf, tiedOf } from './read/demo';
import { Examples } from './read/examples';
import { Album, Photos } from './photo/photos';
import { Reader } from './read/reader';
import { Reveal } from './reveal';
import { arrange, panelAt, roomForNames } from './screen';
import { Scrolls } from './scrolls/scrolls';
import { Share } from './share/share';
import { Sound } from './sound';
import { browserShelf, DraftStore, LineStore, StampStore } from './store';
import { Ties } from './tie';
import { TextLayer, type Hung } from './textLayer';
import { loadFaceArt } from './wall/face';
import { HANDS } from './wall/hands';
import { Prints } from './wall/prints';
import { loadArt, loadTexture, Wall } from './wall/wall';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = new Calm();
new About($('app'), $('about'), calm);
const sound = new Sound($<HTMLButtonElement>('sound'));
/** walks up to the wall while the light of the opening goes */
let arrive = (_ms: number) => {};
const intro = new Intro($('app'), () => calm.on, ms => arrive(ms));

async function readPainting(url: string): Promise<Painting> {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
  return paintingFromPixels(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
}

async function loadFonts() {
  const text = [...LINES.map(onWall), ...WORDS].join('');
  // one that cannot be loaded is replaced by the next font of its family list
  await Promise.all(HANDS.map(h => document.fonts.load(h.font.replace('#', '20'), text).catch(e => { console.warn('font', e); })));
}

/** Instead of an empty screen: what is wrong, what to do, and the pictures and lines as an ordinary page. */
function showFallback(title: string, text: string) {
  document.documentElement.classList.add('no3d'); intro.skip();
  $('app').removeAttribute('aria-busy');
  $('fallback-title').textContent = title; $('fallback-text').textContent = text;
  $('fallback-pictures').replaceChildren(...PANELS.map(p => {
    const figure = document.createElement('figure');
    figure.append(Object.assign(new Image(), { src: p.painting, alt: p.alt, width: 1080, height: 1920, loading: 'lazy' }),
      Object.assign(document.createElement('figcaption'), { textContent: p.title }));
    return figure;
  }));
  $('fallback-notes').replaceChildren(...SAMPLES.map(s => Object.assign(document.createElement('li'), { textContent: s.text })));
  $('fallback-scrolls').replaceChildren(...TOPICS.flatMap((t, i) => {
    const list = document.createElement('ol'); list.append(...threadOf(i).map(l => Object.assign(document.createElement('li'), { textContent: l.text })));
    return [Object.assign(document.createElement('h3'), { textContent: `${t.name} 두루마리, ${t.about}` }), list];
  }));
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

/** Lets the browser draw and react before the next piece of work. */
const pause = (ms = 30) => new Promise<void>(done => setTimeout(done, ms));
/** in ms: the later panels are asked for at once, and those that did not come again after each of these */
const AGAIN = [0, 1000, 2500, 6000];
/** longest wait for the handwriting once everything else is there, in ms: the papers are written only once, so a slow line gets its time */
const FONTS = 12_000;
const upright = () => innerWidth < innerHeight;
/**
 * Where the pictures have room between what lies along the upper and the lower edge, in front of one of them and of all six, and how
 * the six are arranged in it. Measured on the page itself, because the letters are as large as the device wants them.
 */
function survey() {
  const app = $('app'), walk = $('walk'), hint = $('hint'), parts = [walk, hint, $('tip')], was = parts.map(p => p.hidden), before = app.className, W = innerWidth, H = innerHeight;
  const look = (shown: HTMLElement, whole: boolean) => {
    app.classList.add('far'); app.classList.toggle('whole', whole); parts.forEach(p => { p.hidden = p !== shown; });
    // the own lines wait beside the pictures; only from afar, when the small roll has gone, their button counts
    const upper = [...document.querySelectorAll(whole ? '.title, .demo, .chip' : '.title, .demo')].map(e => e.getBoundingClientRect());
    return { top: Math.max(...upper.map(r => r.bottom)) + 4, right: Math.max(...upper.filter(r => r.left < W / 2).map(r => r.right)), bottom: H - $('dock').getBoundingClientRect().top + 4 };
  };
  const one = look(walk, false), all = look(hint, true); app.className = before; parts.forEach((p, i) => { p.hidden = was[i]; });
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), letter = Math.max(rem * 0.875, Math.min(rem * 1.0625, W * 0.011));
  const phone = W < 840 && H > 480, panel: Inset = phone ? { top: one.top, bottom: Math.max(one.bottom, W < 360 ? 150 : 138) } : { top: 26, bottom: Math.max(one.bottom, 78) };
  // on a wide screen the picture stands beside the title, unless that is too broad for it
  if (!phone && one.right + 6 > W / 2 - (H - panel.top - panel.bottom) * 0.29) panel.top = one.top;
  let whole: Inset = { top: all.top, bottom: all.bottom }, names: number | undefined, nameless = false;
  if (upright()) {
    whole.bottom += rem * (H < 700 ? 1.35 : 2.5);                         // the names of the rolls
    const room = roomForNames(PANELS.length, W, H - whole.top - whole.bottom, letter * 2.4 + 8); names = room.names; nameless = room.wide < letter * 3.62;
    if (nameless) names = undefined;
  } else {
    // in the middle, as long as the scroll at the upper left does not come under the title; then further down
    const { whole: w } = arrange(PANELS.length, false), scale = (top: number) => Math.min(W / w.w, (H - top - whole.bottom) / w.h), gap = -w.y;
    const first = (top: number) => { const k = scale(top); return top + (H - top - whole.bottom - w.h * k) / 2 + gap * k; };
    let top = 26; while (first(top) < all.top && top < all.top) top += 4;
    whole = { top, bottom: whole.bottom }; nameless = 8.9 * scale(top) < letter * 3.62;
  }
  return { screen: arrange(PANELS.length, upright(), { names }), insets: { panel, whole }, nameless };
}

async function start() {
  const stage = $('stage'), canvas = $<HTMLCanvasElement>('wall');
  const load = async (i: number) => Promise.all([readPainting(PANELS[i].grid), loadTexture(PANELS[i].painting)]);
  const fonts = loadFonts();
  const [first, art, printArt, faceArt] = await Promise.all([load(FIRST), loadArt(import.meta.env.BASE_URL), loadTexture(`${import.meta.env.BASE_URL}art/metoo.webp`), loadFaceArt(import.meta.env.BASE_URL)]);
  await Promise.race([fonts, pause(FONTS)]);
  const store = new LineStore(browserShelf()), photos = new Photos(faceArt.pictures, new Album()), known = photos.load(store.lines);

  await Promise.race([intro.begun, new Promise(done => setTimeout(done, 700))]);

  let room = survey(); const { screen } = room, origin = screen.panels[FIRST], from = PANELS[FIRST].start;
  const wall = new Wall(canvas, art, screen);
  canvas.addEventListener('webglcontextlost', () => showFallback(
    '그림을 그리다 멈췄어요', '기기의 3D 기능이 잠깐 끊겼어요. 다시 열면 대부분 바로 보여요.'));

  const camera = new Camera(screen, { x: origin.x + from.x, y: origin.y + from.y }, innerWidth, innerHeight, room.insets); $('app').classList.toggle('nameless', room.nameless);
  const texts = new TextLayer({ box: $('texts'), notes: $('notes'), picture: $('picture'), status: $('status'), panels: $('panels') }, PANELS, i => goTo(i));
  const lines = LINES.map(onWall), up: (Hung & { painting: Painting } | undefined)[] = [];
  const hang = async (i: number, [painting, texture]: Awaited<ReturnType<typeof load>>) => {
    wall.setPainting(i, texture);
    const sheets = layoutPanel(painting, PANELS[i].seed); if (i !== FIRST) await pause();
    const hung = { sheets, written: wall.hang(i, sheets, lines, WORDS, PANELS[i].seed, line => LINES[line].mind, SEATS.map(s => s.panel === PANELS[i].key ? s : undefined), SAMPLES.length), lines: LINES };
    texts.show(i, hung); up[i] = { ...hung, painting };
  };
  await hang(FIRST, first);

  const toggle = $<HTMLButtonElement>('toggle'), zoomIn = $<HTMLButtonElement>('in'), zoomOut = $<HTMLButtonElement>('out');
  const prev = $<HTMLButtonElement>('prev'), next = $<HTMLButtonElement>('next');
  const reading = PANELS.map(p => p.start);          // where one was reading on every panel, to return there
  let at = FIRST, heading: number | undefined, frame = 0, before = 0, told = false, drawn = false;       // drawn: the visitor has seen the papers become a picture

  // Draw only when something changed; an idle wall costs no battery.
  const draw = (now: number) => {
    cancelAnimationFrame(frame); frame = 0;                        // there is never more than one on its way
    const dt = Math.min(50, now - before); before = now;
    const flying = camera.tick(now, dt), busy = flow.tick(now, dt), held = reader.tick(dt), showing = reveal.tick(dt), alive = motion.tick(dt, camera), lighting = lamp.tick(dt); reader.update(camera);
    const tied = ties.tick(dt), moving = flying || busy || held || showing || alive || lighting || tied;
    const { far, wide, view } = camera, whole = wide > 0.9;
    if (!flying) heading = undefined;
    if (whole && !reveal.playing && !lamp.on) {                                     // seen together, the six pictures come alive without anything else
      motion.wake();
      if (motion.running && !told) { told = true; scene.say(`${texts.absent.size ? '' : '여섯 '}그림이 종이인 채로 하나씩 차례로 움직여요.`); }
    }
    if (wide < 0.4 && heading === undefined) at = camera.panel;        // from further away the last panel stays the current one
    if (far < 0.3 && !moving) { const o = camera.screen.panels[at]; reading[at] = { x: view.x - o.x, y: view.y - o.y }; }
    wall.render(camera); texts.update(camera, at); flow.mine.update(camera); reveal.update(camera); scrolls.update();
    toggle.textContent = far > 0.6 ? '글 읽기' : '그림 보기';
    zoomIn.disabled = view.h <= camera.closestHeight * 1.001; zoomOut.disabled = view.h >= camera.fitHeight * 0.999;
    $('app').classList.toggle('far', far >= 0.6); $('app').classList.toggle('whole', whole);
    $('walk').hidden = far < 0.6 || whole; $('hint').hidden = !whole; drawn ||= far > 0.8; advise(far, wide); stage.classList.toggle('whole', whole);
    $('here').textContent = PANELS[at].title; const { word, says } = PANELS[at].means, means = $('means'); means.hidden = $('walk').hidden || texts.absent.has(at); if (means.firstElementChild!.textContent !== word) { means.firstElementChild!.textContent = word; means.lastElementChild!.textContent = says; }
    // not `disabled`, that would take the keyboard focus away at the ends of the row
    const first = at === 0, last = at === PANELS.length - 1;
    prev.setAttribute('aria-disabled', String(first)); next.setAttribute('aria-disabled', String(last));
    prev.setAttribute('aria-label', first ? '앞 그림 없음' : `앞 그림, ${PANELS[at - 1].title}`);
    next.setAttribute('aria-label', last ? '다음 그림 없음' : `다음 그림, ${PANELS[at + 1].title}`);
    // something above may have asked for the next one already
    before = now; if (moving) frame ||= requestAnimationFrame(draw);
  };
  /** One thing to try at a time: what is known already is not said again. */
  const advise = (far: number, wide: number) => {
    const gap = texts.absent.has(at); $('absent').hidden = !gap || wide > 0.4; if (gap) $('absent').textContent = absent(PANELS[at]);
    const text = far > 0.5 || gap ? '' : !examples.known && !drawn && !flow.mine.lines.length ? '‘한 줄 남기기’를 눌러 바꾸고 싶은 불편을 적어 보세요. 글이 모여 새해 그림이 돼요.' : !examples.known ? '종이를 누르면 크게 읽을 수 있어요' : !drawn ? '‘그림 보기’를 누르면 이 글들이 그림이 돼요' : '';
    $('tip').hidden = !text; if (text && $('tip').textContent !== text) $('tip').textContent = text;
  };
  const changed = () => { if (!frame) { before = performance.now(); frame = requestAnimationFrame(draw); } };
  const fly = (to: View, ms: number, slow = false) => { camera.flyTo(to, calm.on ? 0 : ms, slow); changed(); };

  /** Goes to a panel, if there is one of that number: in front of the whole picture, or close enough to read its notes. */
  function goTo(i: number, close = false) {
    if (!PANELS[i]) return;
    const o = camera.screen.panels[i], p = reading[i], walk = Math.abs(i - at);
    at = heading = i;
    fly(close ? { x: o.x + p.x, y: o.y + p.y, h: camera.nearHeight } : camera.panelView(i), 900 + Math.min(walk, 3) * 200 + (camera.wide > 0.4 ? 500 : 0));
  }

  const scene: Scene = {
    stage, app: $('app'), camera, wall, art: faceArt, photos, panels: PANELS, calm: () => calm.on, changed,
    here: () => at, painting: i => up[i]?.painting, absent: i => texts.absent.has(i),
    approach: (i, p, h, ms, slow) => { const o = camera.screen.panels[i]; at = heading = i; fly({ x: o.x + p.x, y: o.y + p.y, h }, ms, slow); },
    neighbour: (i, x, y) => up[i]?.written.reduce<{ d: number; text?: string }>((best, w) => {
      const s = up[i]!.sheets[w.sheet], d = Math.hypot(s.x - x, s.y - y);
      return d < best.d ? { d, text: LINES[w.line].text } : best;
    }, { d: Infinity }).text,
    say: text => { $('say').textContent = text; },
  };
  const late = await Promise.race([known.then(() => false), new Promise<boolean>(ok => setTimeout(ok, 1500, true))]);        // the wall does not wait for photos for ever
  const drafts = new DraftStore(browserShelf()), reader = new Reader(scene), flow = new WritingFlow(scene, $('write'), store, drafts, reader);
  if (late) void known.then(() => flow.mine.refresh());
  const examples = new Examples(scene, reader, up, new StampStore(browserShelf()), new Prints(wall, printArt), texts);
  examples.free = () => !flow.mine.asleep; examples.show(FIRST);
  const motion = new Motion(wall, PANELS, FILM, () => calm.on, changed);
  calm.onChange(changed);
  const reveal = new Reveal(scene, flow.mine, motion, () => $('whole').click());
  flow.onPinned(({ line, kept, note }) => reveal.play(line, kept, note)); flow.mine.onLost = (line, note) => reveal.lost(line, note);
  flow.mine.find = line => reveal.play(line);
  reader.onTake = () => { reveal.close(); lamp.taken(); ties.taken(); sound.play('paper', 0.6); };
  const lamp = new Lamp(scene, litOf(scene, up, flow.mine, examples), texts, reader, ms => { motion.sleep(); fly(camera.wholeView(), ms, true); });
  const papers = tiedOf(scene, store, examples, flow.mine), ties = new Ties(scene, papers, reader); ties.lit = ref => lamp.has(ref); ties.loose = () => flow.loose; ties.refresh();
  /** What the page says about the lines on the wall stays true when the visitor's own hang among them. */
  const tellWhose = () => {
    const own = flow.mine.lines.length > 0; $('whose').textContent = own ? '내 글 말고는' : '벽에 붙은 글은';
    $('notes').setAttribute('aria-label', `벽에 붙은 한 줄. ${own ? '내 글 말고는 ' : ''}모두 가상의 예시 글이에요. 화살표로 옆 종이로 가고 엔터로 크게 읽어요.`);
  };
  flow.mine.onChange = () => { ties.refresh(); lamp.gather(); tellWhose(); }; tellWhose();
  flow.front = ref => { const look = papers.look(ref), at = papers.locate(ref); return look && at && { ...look, ...at }; };
  ties.onAnswer = to => { quiet(); flow.answer(to); };
  const quiet = () => { reveal.leave(); lamp.off(); motion.sleep(); motion.prepare(); };
  examples.onStamp = there => { if (there) sound.play('stamp'); };
  flow.onNoise = noise => { if (noise === 'pin') { sound.play('paper', 0.8, 0.19); sound.play('pin', 1, 0, 0.19); } else sound.play('stamp', 0.8); };
  const share = new Share(scene, flow.mine);
  reveal.onShare = line => void share.open(line); flow.mine.share = line => void share.open(line);
  // a plain jump to a place on the page would only scroll; this one takes the keyboard along
  document.querySelector<HTMLElement>('.skip')!.onclick = e => { e.preventDefault(); $('write').focus(); };
  // the clip has the time of writing to arrive
  $('write').addEventListener('click', quiet);

  const scrolls = new Scrolls({ stage, app: scene.app, camera, store, drafts, calm: scene.calm, changed, say: scene.say, opening: () => { reveal.leave(); lamp.off(); reader.putBack(false); }, goThere: () => $('whole').click(), topic: t => lamp.light(t), pulled: speed => sound.pull(speed), sealed: () => sound.play('stamp', 0.8) });
  flow.onScroll((topic, draft) => scrolls.show(topic, { draft, from: $('write') }));

  attachGestures(stage, camera, () => { heading = undefined; reveal.taken(); lamp.taken(); ties.taken(); changed(); }, () => calm.on, p => {
    if (scrolls.tapped() || reveal.tapped() || flow.tapped(p) || examples.tapped(p) || lamp.tapped()) return;
    // from afar any panel, in front of one panel its neighbours
    const i = camera.far > 0.9 ? panelAt(camera.screen, p, camera.view, camera.fold, camera.width, camera.height) : undefined;
    if (i !== undefined && (i !== at || camera.wide > 0.4)) goTo(i);
  });
  stage.addEventListener('keydown', e => {
    const step = { PageUp: -1, PageDown: 1 }[e.key]; if (!step) return;
    e.preventDefault();
    goTo(at + step, camera.far < 0.6);
  });
  toggle.onclick = () => goTo(at, camera.far > 0.6);
  prev.onclick = () => goTo(at - 1); next.onclick = () => goTo(at + 1);
  $('whole').onclick = () => fly(camera.wholeView(), 1800);
  zoomIn.onclick = () => fly(camera.step(false), camera.wide > 0.02 ? 1200 : 320);
  zoomOut.onclick = () => { const to = camera.step(true); fly(to, to.h > camera.panelHeight * 1.01 ? 1500 : 420); };
  const resized = () => {
    room = survey(); scene.app.classList.toggle('nameless', room.nameless);
    camera.resize(innerWidth, innerHeight, room.screen, room.insets); wall.arrange(room.screen); wall.resize(innerWidth, innerHeight); reveal.resized(); reader.resized(); changed();
  };
  addEventListener('resize', resized);
  // the letters have come, are larger now, or say something else: only then something moves
  const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b), check = () => {
    // with large letters there is no room beside the title: then the small roll does not hang from the edge of the screen
    $('top').classList.toggle('stacked', innerWidth >= 380 && $('side').offsetTop > 60);
    const now = survey(); if (!same(now, room)) resized(); };
  new ResizeObserver(check).observe($('top')); document.fonts.addEventListener('loadingdone', check);

  wall.resize(innerWidth, innerHeight); draw(performance.now());
  $('app').removeAttribute('aria-busy');
  arrive = ms => { const { view } = camera; camera.flyTo({ ...view, h: view.h * 1.35 }, 0); fly(view, ms); };
  intro.ready();

  // The other five panels follow, nearest first, while one already looks around.
  // One that does not come is asked for again later and in the end left out: whoever is writing by now must not lose the wall.
  let rest = PANELS.map((_, i) => i).filter(i => i !== FIRST).sort((a, b) => Math.abs(a - FIRST) - Math.abs(b - FIRST));
  for (const wait of AGAIN) {
    const missing: number[] = []; if (rest.length) await pause(wait);
    for (const i of rest) {
      await pause();
      try { await hang(i, await load(i)); } catch (e) { console.warn(PANELS[i].key, e); missing.push(i); continue; }
      flow.ready(); examples.show(i); ties.refresh(); lamp.gather(); changed();
    }
    rest = missing;
  }
  texts.absent = new Set(rest); changed();
  $('app').dataset.panels = 'ready';
}

if (!has3d()) {
  showFallback('이 기기에서는 3D 벽을 볼 수 없어요',
    '글은 3D 없이도 쓸 수 있어요. 벽까지 보려면 브라우저를 최신으로 바꾸거나 다른 기기로 열어 보세요. 그림과 예시 글은 아래에 있어요.');
} else {
  void intro.play();
  start().catch(e => {
    console.error(e);
    showFallback('벽을 불러오지 못했어요', '인터넷 연결을 확인하고 다시 열어 주세요. 3D 없이 글만 쓸 수도 있어요. 그림과 예시 글은 아래에 있어요.');
  });
}
