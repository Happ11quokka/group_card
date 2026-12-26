// The picture somebody sends to a friend: their own line large enough to read, the painting it became part of, and a red
// thread between the two. Drawn on this device when somebody asks for it, and only then; nothing is uploaded.
import type { Scene } from '../compose/scene';
import { formOf, paperOf, type Line } from '../line';
import { BORDER, PITCH, TALL } from '../screen';
import { paintFace, pinOf, planOf } from '../wall/face';

/** 4:5, the tallest shape that chats and feeds show without cutting it */
export const SIZE = { w: 1080, h: 1350 };
export const NAME = '한 줄로 그리는 새해', ABOUT = '내가 바꾸고 싶은 행정 불편 한 줄', MADE = '그림은 생성형 AI로 만들었어요';
const PAINTING = { h: 1254, y: 40, right: 44 }, INK = '#2a2428', RED = '#c22a18', SAEKDONG = ['#c8321f', '#f0b429', '#1f4fa3', '#2c7a56', '#ef8fa5'];
const font = (px: number) => `700 ${px}px 'Gowun Batang', serif`;

const load = async (name: string) => { const i = new Image(); i.src = `${import.meta.env.BASE_URL}art/${name}.webp`; await i.decode(); return i; };

/** The paper alone, `w` x `h` large in the middle of the canvas, with its deckle edge, words and pieces. The sheet fills the middle 80 % of its cell in sheets.webp. */
function paper(line: Line, art: Scene['art'], w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, cell = art.sheets.naturalWidth / 4, { sheet } = planOf(line.form), face = paintFace(line, art, Math.round(w));
  const W = c.width = Math.ceil(Math.max(face.width, w * 1.25)), H = c.height = Math.ceil(Math.max(face.height, h * 1.25));
  const skin = () => g.drawImage(art.sheets, sheet % 4 * cell, Math.floor(sheet / 4) * cell, cell, cell, W / 2 - w * 0.625, H / 2 - h * 0.625, w * 1.25, h * 1.25);
  if (sheet < 0) { g.drawImage(face, (W - face.width) / 2, (H - face.height) / 2); return c; }        // a photo sticker has no sheet below it
  skin(); g.globalCompositeOperation = 'multiply';
  const { color } = paperOf(line.paper), light = Math.min(1.1, 1 / Math.max(...color)); g.fillStyle = `rgb(${color.map(v => Math.round(v * 255 * light)).join(' ')})`; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-in'; skin();
  g.globalCompositeOperation = 'source-over'; g.drawImage(face, (W - face.width) / 2, (H - face.height) / 2);
  return c;
}

export async function sharePicture(scene: Scene, line: Line): Promise<HTMLCanvasElement> {
  const panel = scene.panels.findIndex(p => p.key === line.spot.panel), { title } = scene.panels[panel], site = import.meta.env.VITE_SITE_URL?.replace(/^https?:\/\//, '') ?? '';
  const [hanji, pins] = await Promise.all([load('wall'), load('pins'), document.fonts.load(font(40), NAME + ABOUT + MADE + title + site)]);
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = SIZE.w; c.height = SIZE.h; g.imageSmoothingQuality = 'high';

  // hanji, and the saekdong edge of the title slip
  g.fillStyle = '#f6efe0'; g.fillRect(0, 0, SIZE.w, SIZE.h);
  g.drawImage(hanji, 0, 0, SIZE.h, SIZE.h);
  SAEKDONG.forEach((f, i) => { g.fillStyle = f; g.fillRect(0, SIZE.h * i / 5, 22, SIZE.h / 5 + 1); });

  // the panel, drawn twice as large first, so that every little paper keeps a clean edge
  const h = PAINTING.h, w = h * PITCH / TALL, left = SIZE.w - PAINTING.right - w, unit = w / PITCH;
  const wall = scene.wall.picture(panel, w * 2); scene.changed();
  g.save(); g.shadowColor = 'rgba(58,28,16,.5)'; g.shadowBlur = 34; g.shadowOffsetY = 14; g.drawImage(wall, left, PAINTING.y, w, h); g.restore();

  // where the own line hangs in it
  const { x, y } = line.spot, size = formOf(line.form), at = { x: left + (x + BORDER) * unit, y: PAINTING.y + h - (y + BORDER) * unit };
  // the paper covers the lower left corner; should the line hang just there, it moves up and the title goes down
  // up to 120 letters stand on a postcard: it is held larger
  const photo = line.form === 'photo', wide = line.form === 'memo' ? 486 : photo ? 520 : 640, high = wide * size.h / size.w, top = at.x < 54 + wide + 70 && at.y > SIZE.h - high - 190;
  const mid = { x: 54 + wide / 2, y: top ? 78 + high / 2 : SIZE.h - 98 - high / 2 }, place = pinOf(line), pin = { x: mid.x + 6 + place.x / size.w * wide, y: mid.y - place.y / size.h * high };

  // name of the campaign, written from top to bottom as on a scroll
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
  const from = top ? mid.y + high / 2 + 74 : 92, step = Math.min(63, (SIZE.h - high - 330) / 11);
  g.font = font(step * 0.98); let row = from;
  for (const word of NAME.split(' ')) { for (const l of word) { g.fillText(l, 236, row); row += step; } row += step * 0.36; }
  g.font = font(step * 0.43); row = from - step * 0.2;
  for (const word of ABOUT.split(' ')) { for (const l of word) { g.fillText(l, 152, row); row += step * 0.46; } row += step * 0.2; }

  // red thread and ring: this paper is that one there
  const ring = Math.max(size.w, size.h) * unit * 0.78, a = Math.atan2(pin.y - at.y, pin.x - at.x), end = { x: at.x + Math.cos(a) * ring, y: at.y + Math.sin(a) * ring };
  const thread = () => { g.beginPath(); g.moveTo(pin.x, pin.y); if (top) g.lineTo(end.x, end.y); else g.quadraticCurveTo(pin.x + (end.x - pin.x) * 0.45, Math.min(pin.y - 64, end.y - 10), end.x, end.y); g.stroke(); };
  const circle = () => { g.beginPath(); g.ellipse(at.x, at.y, ring, ring * 0.94, 0.3, a - 0.3 + Math.PI * 2, a - 0.3 + 0.12, true); g.stroke(); };
  const tie = () => { g.lineCap = 'round'; g.save(); g.shadowColor = 'rgba(40,10,4,.5)'; g.shadowBlur = 5; g.shadowOffsetY = 4; g.strokeStyle = RED; g.lineWidth = 5; thread(); g.restore(); };
  // it never runs across the words or a face: over the upper edge of the paper, or behind it
  if (top || photo) tie();
  const sheet = paper(line, scene.art, wide, high);
  g.save(); g.translate(mid.x, mid.y); g.rotate(-0.045); g.shadowColor = 'rgba(40,18,8,.55)'; g.shadowBlur = 30; g.shadowOffsetX = 5; g.shadowOffsetY = 16;
  g.drawImage(sheet, -sheet.width / 2, -sheet.height / 2); g.restore();
  if (!top && !photo) tie();
  g.strokeStyle = '#fff6e6'; g.lineWidth = 12; circle(); g.strokeStyle = RED; g.lineWidth = 7; circle();
  const cell = pins.naturalHeight; g.save(); g.shadowColor = 'rgba(40,18,8,.5)'; g.shadowBlur = 6; g.shadowOffsetX = 3; g.shadowOffsetY = 5; g.drawImage(pins, cell, 0, cell, cell, pin.x - 34, pin.y - 34, 68, 68); g.restore();

  g.textAlign = 'left'; g.fillStyle = INK; g.font = font(21); g.fillText(site, 48, SIZE.h - 23);
  g.textAlign = 'right'; g.fillStyle = '#5a4a48'; g.font = font(17); g.fillText(MADE, SIZE.w - PAINTING.right, SIZE.h - 23);
  return c;
}
