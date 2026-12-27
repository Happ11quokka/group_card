// The public wall: the painting of the six panels made of blank paper, and on it only what people have really written. The paper is up
// before anything comes from the server, so the pictures are whole on the first day and when the server is away.
//
// A line is written on the easy page, or here at the desk (writing.ts) by those who want to decorate their paper or go on from another one.
import './together.css';
import { Calm } from '../calm';
import { attachGestures, Camera, usual, type View } from '../camera';
import { About, PUBLIC } from '../about';
import '../compose/compose.css';
import { toPanel, type Scene } from '../compose/scene';
import { PANELS } from '../data/panels';
import { Intro } from '../intro';
import { Lamp } from '../lamp';
import { Photos } from '../photo/photos';
import { Reader } from '../read/reader';
import { arrange, panelAt, project, roomForNames } from '../screen';
import type { OwnLine } from '../shared/api';
import { getLine, own, Refused } from '../shared/client';
import { TextLayer } from '../textLayer';
import { label, Ties } from '../tie';
import { loadFaceArt } from '../wall/face';
import { HANDS } from '../wall/hands';
import { loadArt, loadTexture, Wall } from '../wall/wall';
import { offerAgree } from './agree';
import { around } from './around';
import { gather, wanted, wayTo, type Gathered } from './gather';
import { album, stillDressed } from './keepsake';
import { Lines, type Hanging } from './lines';
import { Onward } from './onward';
import { litOf, tiedOf } from './papers';
import { Writing, type Lying } from './writing';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = new Calm();
const upright = () => innerWidth < innerHeight;
const pause = (ms = 30) => new Promise<void>(done => setTimeout(done, ms));
/** in ms: a picture that did not come is asked for again after each of these */
const AGAIN = [0, 1000, 2500, 6000];
/** longest wait for all six pictures before the wall is shown, and for the handwriting before the lines are, in ms */
const PICTURES = 6000, FONTS = 12_000;

/** Through the doors of a hanok from the village (src/village/main.ts). The address says so once: whoever loads the page again is here already. */
let door: Intro | undefined, arrive = (_ms: number) => {};
{
  const to = new URL(location.href); if (to.searchParams.get('from') === 'village') { to.searchParams.delete('from'); history.replaceState(history.state, '', to); door = new Intro($('app'), () => calm.on, ms => arrive(ms), true); }
}

/** Instead of an empty window: what is wrong, and the way to the page where everything works without 3D. */
function showInstead(title: string, text: string, again = false) {
  door?.skip();
  document.documentElement.classList.add('no3d'); $('app').removeAttribute('aria-busy');
  $('instead-title').textContent = title; $('instead-text').textContent = text; $('retry').hidden = !again; $('retry').onclick = () => location.reload();
  $('pictures').replaceChildren(...PANELS.map(p => Object.assign(new Image(), { src: p.painting, alt: p.alt, width: 1080, height: 1920, loading: 'lazy' })));
  $('instead').hidden = false;
}

function has3d() {
  try { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; }
}

async function start() {
  const stage = $('stage'), canvas = $<HTMLCanvasElement>('wall'), asked = gather().catch((e: unknown) => e), base = import.meta.env.BASE_URL;
  const [art, faceArt] = await Promise.all([loadArt(base), loadFaceArt(base)]);

  const screen = arrange(PANELS.length, upright(), { scrolls: false }), wall = new Wall(canvas, art, screen);
  canvas.addEventListener('webglcontextlost', () => showInstead('그림을 그리다 멈췄어요', '기기의 3D 기능이 잠깐 끊겼어요. 다시 열면 대부분 바로 보여요.', true));
  /** Very large letters on a small window: what is only nice to know goes, so that title and buttons do not meet. */
  const tighten = () => { const app = $('app'), rem = parseFloat(getComputedStyle(document.documentElement).fontSize); app.classList.remove('cramped'); app.classList.toggle('cramped', $('slip').offsetHeight + $('write').parentElement!.offsetHeight + rem * 7 > innerHeight * 0.75); };
  /** what the title takes away from the pictures on an upright phone; 92: where they begin otherwise (camera.ts) */
  const below = () => Math.max(0, $('slip').getBoundingClientRect().bottom + 4 - 92);
  /** and the buttons at the foot: with large letters they break into more rows. One more row is for the tip or the way to the other pictures; 126: what the camera keeps free by itself. In a narrow window that row takes two lines */
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize), narrow = () => innerWidth < 21.25 * rem() && !$('app').classList.contains('cramped');
  const foot = () => Math.max(0, $('write').parentElement!.offsetHeight + (narrow() ? 5.2 : 3.75) * rem() + 14 - 126);
  /** and so do the names below the pictures (.panels span) */
  const names = () => upright() && narrow() ? roomForNames(PANELS.length, innerWidth, innerHeight - 92 - below() - 126 - foot(), 2.25 * rem() + 10, false).names : undefined;
  tighten(); const camera = new Camera(screen, { x: 0, y: 0 }, innerWidth, innerHeight, usual(innerWidth, innerHeight, below(), foot())); camera.flyTo(camera.wholeView(), 0);
  const texts = new TextLayer({ box: $('texts'), notes: $('notes'), picture: $('picture'), status: $('status'), panels: $('panels') }, PANELS, i => goTo(i), '');

  const toggle = $<HTMLButtonElement>('toggle'), zoomIn = $<HTMLButtonElement>('in'), zoomOut = $<HTMLButtonElement>('out'), prev = $('prev'), next = $('next');
  let at = 0, heading: number | undefined, frame = 0, before = 0, turn = 0, empty = false, shown = 0;       // shown: which folding screen's lines hang here. turn: counts what moves the camera, so that a slow walk to a line ends with the first touch
  /** the line somebody came for, until a paper is taken */
  let target: Hanging | undefined;
  const flags = new Map<string, HTMLElement>();
  /** the lines have come for the first time, or it is known that they do not */
  let began = () => {}; const first = new Promise<void>(done => { began = done; });

  // Draw only when something changed; an idle wall costs no battery.
  const draw = (now: number) => {
    cancelAnimationFrame(frame); frame = 0;
    const dt = Math.min(50, now - before); before = now;
    const flying = camera.tick(now, dt), held = reader.tick(dt), lighting = lamp.tick(dt); reader.update(camera); const moving = [flying, held, lighting, ties.tick(dt)].some(Boolean);
    const { far, wide, view } = camera, whole = wide > 0.9; if (!flying) heading = undefined;
    if (wide < 0.4 && heading === undefined) at = camera.panel;
    wall.render(camera); texts.update(camera, at); showFlags(far);
    toggle.textContent = far > 0.6 ? '가까이 보기' : '그림 보기';
    zoomIn.disabled = view.h <= camera.closestHeight * 1.001; zoomOut.disabled = view.h >= camera.fitHeight * 0.999;
    $('walk').hidden = far < 0.6 || whole; stage.classList.toggle('whole', whole); advise(far, whole);
    $('here').textContent = PANELS[at].title; const { word, says } = PANELS[at].means, means = $('means'); means.hidden = $('walk').hidden || texts.absent.has(at); if (means.firstElementChild!.textContent !== word) { means.firstElementChild!.textContent = word; means.lastElementChild!.textContent = says; }
    const n = lines.hung[at].written.length, list = `${PANELS[at].title} 그림에 붙은 한 줄${n ? ` ${n}개. 화살표로 옆 종이로 가고 엔터로 크게 읽어요.` : ', 아직 없음'}`; if ($('notes').ariaLabel !== list) $('notes').ariaLabel = list;
    // not `disabled`, that would take the keyboard focus away at the ends of the row
    for (const [b, i, no, way] of [[prev, at - 1, '앞 그림 없음', '앞 그림'], [next, at + 1, '다음 그림 없음', '다음 그림']] as const) { b.setAttribute('aria-disabled', String(!PANELS[i])); b.setAttribute('aria-label', PANELS[i] ? `${way}, ${PANELS[i].title}` : no); }
    before = now; if (moving) frame ||= requestAnimationFrame(draw);
  };
  const changed = () => { if (!frame) { before = performance.now(); frame = requestAnimationFrame(draw); } };
  /** Where the flight goes. A function works it out anew for a window that has changed its size meanwhile, see `fit`. */
  let aim: (() => View) | undefined;
  const fly = (to: View | (() => View), ms: number, slow = false) => { turn++; aim = typeof to === 'function' ? to : undefined; camera.flyTo(aim?.() ?? to as View, calm.on ? 0 : ms, slow); changed(); };

  /** One thing to try at a time. */
  const advise = (far: number, whole: boolean) => {
    const some = lines.hung[at].written.length > 0;
    const text = whole ? '그림을 누르면 가까이 볼 수 있어요' : texts.absent.has(at) ? '이 그림은 불러오지 못했어요. 페이지를 다시 열면 보일 수 있어요.' : far > 0.5 || !ready ? ''
      : empty ? '아직 빈 한지예요. 첫 한 줄을 써 주세요' : !some ? '이 그림에는 아직 글이 없어요' : !lines.known ? '종이를 누르면 크게 읽을 수 있어요' : '';
    $('tip').hidden = !text || !$('notice').hidden; if ($('tip').textContent !== text) $('tip').textContent = text;
  };

  /** The place to read at on a panel: its newest line, a little aside when that brings others into the free part of the window as well. */
  const spot = (i: number) => {
    const all = lines.newest(i).map(f => f.sheet); if (!all.length) return PANELS[i].start;
    const px = camera.height / camera.nearHeight, taken = Math.max($('slip').offsetHeight, $('write').parentElement!.offsetHeight) + 20; return around(all, innerWidth / px - 1.2, (innerHeight - 2 * taken) / px - 1.2);
  };
  /** Where one is or is going to, as `fly` takes it: the same place in front of the same picture, whatever becomes of the window. */
  const here = (): (() => View) => {
    if (camera.flying && aim) return aim; if (camera.wide > 0.98 && !camera.flying) return () => camera.wholeView(); const i = camera.panel; if (camera.far > 0.98 && !camera.flying) return () => camera.panelView(i);
    const v = camera.goal, o = camera.screen.panels[i], [dx, dy, near] = [v.x - o.x, v.y - o.y, v.h / camera.nearHeight]; return () => { const o = camera.screen.panels[i]; return { x: o.x + dx, y: o.y + dy, h: near * camera.nearHeight }; };
  };
  const approach: Scene['approach'] = (i, p, h, ms, slow) => { at = heading = i; const near = h / camera.nearHeight; fly(() => { const o = camera.screen.panels[i]; return { x: o.x + p.x, y: o.y + p.y, h: near * camera.nearHeight }; }, ms, slow); };
  /** Goes to a panel, if there is one of that number: in front of the whole picture, or close enough to read. */
  function goTo(i: number, close = false) {
    if (!PANELS[i]) return;
    const ms = 900 + Math.min(Math.abs(i - at), 3) * 200 + (camera.wide > 0.4 ? 500 : 0);
    if (close) approach(i, spot(i), camera.nearHeight, ms); else { at = heading = i; fly(() => camera.panelView(i), ms); }
  }

  const scene = { stage, app: $('app'), camera, wall, panels: PANELS, calm: () => calm.on, changed, here: () => at, approach, art: faceArt, say: (text: string) => { $('say').textContent = text; } };
  const reader = new Reader(scene), lines = new Lines(scene, reader, texts, faceArt); let ready = false;
  const photos = new Photos(faceArt.pictures, album); void photos.load(stillDressed()).then(() => reader.resized());
  const writing = new Writing(scene, photos, { look: id => ties.papers.look(id), ready: line => join(line), up: (line, from, words) => putUp(line, from, words), tell: text => tell(text) });
  const onward = new Onward(scene, reader, lines); new About($('app'), $('about'), calm, PUBLIC);
  // first in the row below a paper: the stamp
  offerAgree(scene, reader, lines, scene.say, (id, text) => {
    lines.remove(id); if (target?.line.id === id) target = undefined; $('say').textContent = ''; counted(); stage.focus({ preventScroll: true }); tell(text); setTimeout(() => { if ($('notice-text').textContent === text) tell(''); }, 8000);
  });
  const lamp = new Lamp(scene, litOf(lines), texts, reader, ms => fly(() => camera.wholeView(), ms, true), { here, fly }), ties = new Ties(scene, tiedOf(camera, lines, () => !writing.closed), reader);
  ties.lit = id => lamp.has(id); ties.onAnswer = id => { lamp.off(); reader.putBack(false); writing.answer(id); };
  lines.onShow = () => { ties.refresh(); lamp.gather(); };
  reader.onTake = () => { turn++; target = undefined; lamp.taken(); ties.taken(); tell(''); };
  // the paper this one goes on from hangs on another folding screen: no thread reaches there, but a way does
  reader.offers.push(async ({ ref }, { links }) => {
    const to = lines.at(ref)?.line.replyTo; if (!to || lines.at(to)) return;
    const front = await getLine(to).catch(() => undefined); if (!front?.screen || reader.ref !== ref) return;
    const a = document.createElement('a'); a.href = wayTo(front.screen, front.id); label(a, '앞글', front.text); links.prepend(a); reader.resized();
  });

  /** Small slips on the wall: the visitor's own lines, and the one somebody came for. */
  function showFlags(far: number) {
    const shown = lines.all.filter(f => f.line.id === target?.line.id || f.line.mine && far < 0.5 && f.panel === at);
    for (const [id, e] of flags) if (!shown.some(f => f.line.id === id)) { e.remove(); flags.delete(id); }
    for (const { line, sheet: s, panel } of shown) {
      let e = flags.get(line.id); if (!e) { flags.set(line.id, e = document.createElement('div')); e.className = 'flag'; e.append(document.createElement('b')); $('flags').append(e); }
      const p = project(camera.screen, panel, s, camera.view, camera.fold, camera.width, camera.height), k = camera.pxPerUnit;
      e.classList.toggle('here', line.id === target?.line.id); e.hidden = !!reader.holds(line.id);
      e.firstChild!.textContent = line.waiting ? '내 한 줄, 확인 중' : line.mine ? '내 한 줄' : '이 글이에요';
      e.style.cssText = `left:${p.x}px;top:${p.y}px;width:${s.w * k}px;height:${s.h * k}px;rotate:${-s.rot}rad`;
    }
  }

  /** To the line somebody came for: first where it is in the picture, then close enough to read. */
  async function visit(id: string) {
    const f = target = lines.at(id); if (!f) { tell('이 글은 지금 볼 수 없어요. 지워졌거나 가려졌을 수 있어요.'); return; }
    $('say').textContent = `${f.line.mine ? '내 한 줄이' : '찾는 글이'} 붙은 곳으로 가요. ${PANELS[f.panel].title} 그림이에요. ${f.line.text}`;
    if (!calm.on) { goTo(f.panel); const mine = turn; await pause(2600); if (turn !== mine) return; }
    approach(f.panel, f.sheet, camera.nearHeight, 1800, true);
  }

  /** How many lines everybody can read here. */
  function counted() { const read = lines.all.filter(f => !f.line.waiting).length; empty = !lines.all.length; $('count').textContent = read ? `모두의 한 줄 ${read.toLocaleString('ko')}개가 붙어 있어요` : '모두의 한 줄이 이 종이를 채워요'; }
  // one that cannot be loaded is replaced by the next font of its family list
  const fonts = (text: string, wait = FONTS) => Promise.race([pause(wait), Promise.all(HANDS.map(h => document.fonts.load(h.font.replace('#', '20'), text).catch(e => { console.warn('font', e); })))]);

  /** `more`: what can be done about it */
  const tell = (text: string, again = false, ...more: HTMLElement[]) => { $('notice').hidden = !text; $('notice-text').textContent = text; $('again').hidden = !again; $('notice-more').replaceChildren(...more); changed(); };
  /** What came from the server goes up. */
  async function receive(answer: unknown) {
    if (answer instanceof Error || !answer) { if (!(answer instanceof Refused)) console.error(answer); tell(answer instanceof Refused ? answer.message : '글을 불러오지 못했어요.', true); return; }
    const { screen, standing, lines: all, closed, found } = answer as Gathered, { id } = wanted(), text = all.map(l => l.text).join('');
    if (text) await fonts(text);
    shown = screen; lines.show(all); ready = true; counted(); writing.learn(closed, found);
    const last = standing.filter(n => n < screen).at(-1), later = standing.find(n => n > screen), link = (n: number, words: string) => Object.assign(document.createElement('a'), { href: wayTo(n), textContent: words });
    $('screens').hidden = !last && !later && screen === 1; $('screens').replaceChildren(...last ? [link(last, '지난 병풍')] : [], Object.assign(document.createElement('span'), { textContent: `${screen}번째 병풍` }), ...later ? [link(later, '다음 병풍')] : []);
    fit();
    $('app').dataset.lines = 'ready'; if (id) void visit(id);
  }
  /** A line that was just taken hangs among the others: on this screen, or on the one where the server has found a place. */
  async function join(line: OwnLine) {
    await first; const up = { ...line, mine: true, waiting: line.status === 'waiting' };
    if (shown !== line.screen) { const there = await gather({ id: line.id }).catch(() => undefined); if (there) await receive(there); }
    if (shown !== line.screen) return;
    await fonts(line.text, 3000);
    // whoever hung there before is gone, or the server would not have given the place away
    lines.show([...lines.all.map(f => f.line).filter(l => l.id !== line.id && l.slot !== line.slot), up]); counted();
  }
  /** The paper flies there from the desk, and the visitor goes along. */
  function putUp(line: OwnLine, from: Lying, words: string) {
    if (line.screen) history.replaceState(null, '', wayTo(line.screen, line.id)); const f = lines.at(line.id); if (!f) { tell(words, false, ...onward.ways(line.text)); return; }
    const ms = camera.wide > 0.4 ? 2600 : 1700; target = undefined; approach(f.panel, f.sheet, camera.nearHeight, ms, true);
    reader.fly(lines.paper(f), from, ms, () => { if (!reader.ref) target = lines.at(line.id); tell(words, false, ...onward.ways(line.text)); });
  }
  $('again').onclick = async () => { $('again').hidden = true; $('notice-text').textContent = '글을 불러오고 있어요.'; const now = await gather().catch((e: unknown) => e); tell(''); await receive(now); };
  // The browser may show this wall again just as it was left. An own line that was taken back on another page meanwhile does not hang here any more
  addEventListener('pageshow', e => {
    if (!e.persisted) return; writing.again(); const still = new Set(own().map(o => o.id)), gone = lines.all.map(f => f.line).filter(l => l.mine && !still.has(l.id)); if (!gone.length) return;
    for (const { id } of gone) { if (reader.ref === id) stage.focus({ preventScroll: true }); lines.remove(id); if (target?.line.id === id) target = undefined; if (wanted().id === id) history.replaceState(history.state, '', wayTo(shown)); }
    counted(); tell('');
  });
  addEventListener('hashchange', async () => { if (Writing.asked) { reader.putBack(false); writing.open(); return; } const { id } = wanted(); if (!id) return; if (lines.at(id)) { reader.putBack(false); void visit(id); } else location.reload(); });

  attachGestures(stage, camera, () => { heading = undefined; turn++; lamp.taken(); ties.taken(); changed(); }, () => calm.on, p => {
    if (lines.tapped(p) || lamp.tapped()) return;
    if (camera.far <= 0.9) return;
    const i = panelAt(camera.screen, p, camera.view, camera.fold, camera.width, camera.height); if (i === undefined) return;
    if (i !== at || camera.wide > 0.4) return goTo(i);
    // in front of a picture a touch goes closer: to the nearest line, or to where the finger is when there is none
    approach(i, lines.closest(p)?.sheet ?? toPanel(camera, i, p.x, p.y), camera.nearHeight, 1000);
  });
  stage.addEventListener('keydown', e => { const step = { PageUp: -1, PageDown: 1 }[e.key]; if (!step) return; e.preventDefault(); goTo(at + step, camera.far < 0.6); });
  toggle.onclick = () => {
    const close = camera.far > 0.6; if (!close || lines.newest(at).length || !lines.all.length) { goTo(at, close); return; }
    // nothing to read on this picture: from afar to the newest line of all, in front of a picture to the closest one that has any
    const o = camera.screen.panels, away = (i: number) => Math.hypot(o[i].x - o[at].x, o[i].y - o[at].y), all = lines.newest(), { panel } = camera.wide > 0.4 ? all[0] : all.reduce((a, b) => away(b.panel) < away(a.panel) ? b : a);
    scene.say(`${PANELS[at].title} 그림에는 아직 글이 없어요. 글이 있는 ${PANELS[panel].title} 그림으로 가요.`); goTo(panel, true);
  };
  prev.onclick = () => goTo(at - 1); next.onclick = () => goTo(at + 1);
  $('whole').onclick = () => fly(() => camera.wholeView(), 1800);
  zoomIn.onclick = () => fly(camera.step(false), camera.wide > 0.02 ? 1200 : 320);
  zoomOut.onclick = () => { const to = camera.step(true); fly(to, to.h > camera.panelHeight * 1.01 ? 1500 : 420); };
  $('skip').onclick = e => { e.preventDefault(); $('write').focus(); };
  const fit = () => {
    tighten(); const goal = camera.flying ? camera.goal : undefined, same = camera.width === innerWidth && camera.height === innerHeight;
    const screen = arrange(PANELS.length, upright(), { scrolls: false, names: names() });
    camera.resize(innerWidth, innerHeight, screen, usual(innerWidth, innerHeight, below(), foot())); wall.arrange(screen); wall.resize(innerWidth, innerHeight); reader.resized();
    // Somebody is on the way to a picture or a line. The keyboard of a phone goes away, or it is turned, just when a paper flies up: one arrives there all the same
    const on = goal && (aim ? aim() : same ? goal : undefined); if (on) camera.flyTo(on, calm.on ? 0 : 900); changed();
  };
  addEventListener('resize', fit); calm.onChange(changed);

  // Whoever comes to write does not wait for the pictures, only a moment for the news whether lines are taken at all.
  if (Writing.asked) void Promise.race([asked, pause(2500)]).then(now => { if (now && !(now instanceof Error)) writing.learn((now as Gathered).closed, (now as Gathered).found); if (Writing.asked) writing.open(); });

  // Blank paper for all panels, and each is seen as soon as its picture is there.
  for (let i = 0; i < PANELS.length; i++) { lines.blank(i); await pause(0); }
  const hang = async (i: number) => { for (const wait of AGAIN) { if (wait) await pause(wait); try { wall.setPainting(i, await loadTexture(PANELS[i].painting)); changed(); return; } catch (e) { console.warn(PANELS[i].key, e); } } texts.absent.add(i); changed(); };
  const all = Promise.all(PANELS.map((_, i) => hang(i))); await Promise.race([all, pause(PICTURES)]);
  fit(); draw(performance.now()); $('app').removeAttribute('aria-busy');
  arrive = ms => { const { view } = camera; camera.flyTo({ ...view, h: view.h * 1.25 }, 0); fly(view, ms); }; door?.ready();
  await receive(await asked); began(); await all; $('app').dataset.panels = 'ready';
}

if (!has3d()) showInstead('이 기기에서는 3D 그림을 볼 수 없어요', '쉬운 화면에서 한 줄을 쓰고, 모두의 글을 읽을 수 있어요.');
else { void door?.play(); start().catch(e => { console.error(e); showInstead('그림을 불러오지 못했어요', '인터넷 연결을 확인하고 다시 열어 주세요. 쉬운 화면은 바로 열려요.', true); }); }
