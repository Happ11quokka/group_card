// "이미지 저장": shows the finished picture and gives it away in whichever way this browser can.
//  - Computers and Android: a download. - Phones that can: the share sheet, which on an iPhone also puts it into the photos.
//  - Browsers inside apps (KakaoTalk and others) often can do neither and do not say so. There the picture is an ordinary image
//    to press and hold, and it is shown whole, so that a screenshot always works.
import './share.css';
import type { Mine } from '../compose/mine';
import { el, type Scene } from '../compose/scene';
import type { Line } from '../line';
import { photosOf } from '../photo/photos';
import { NAME, sharePicture } from './picture';

const HTML = `
  <img id="share-image" hidden>
  <p id="share-photo" hidden>이 이미지에는 내 사진이 들어 있어요. 저장하거나 보낼 때만 기기 밖으로 나가요.</p>
  <p id="share-words" role="status"></p>
  <div class="share-buttons"><button type="button" class="main" id="share-send">보내기</button><button type="button" class="main" id="share-save">저장</button><button type="button" class="plain" id="share-close">닫기</button></div>`;

/** What this browser is able to do with a picture. */
export function abilities(agent: string, touch: boolean, canSend: boolean) {
  const inApp = /KAKAOTALK|NAVER\(|DaumApps|Instagram|FBAN|FBAV|\bLine\/|; wv\)/i.test(agent), apple = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touch);
  // a download from inside an app silently does nothing; on an iPhone it hides the picture among the files
  return { inApp, send: canSend && (touch || apple), save: !inApp && !(apple && canSend) };
}

export class Share {
  private box = document.createElement('dialog'); private url = ''; private file?: File; private round = 0;

  constructor(private scene: Scene, private mine: Mine) {
    const { box } = this;
    box.className = 'share'; box.innerHTML = HTML; box.setAttribute('aria-label', '내 한 줄이 담긴 이미지'); scene.app.append(box);
    el(box, '#share-close').onclick = () => box.close();
    el(box, '#share-send').onclick = () => void this.send();
    el(box, '#share-save').onclick = () => this.save();
    box.onclose = () => this.clear();
    // Escape is meant for this dialog alone, not for a paper in the hand behind it
    box.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation(); });
  }

  /** Makes the picture of a line. Must only be called because somebody has asked for it. */
  async open(line: Line) {
    const { box } = this, image = el<HTMLImageElement>(box, '#share-image'), round = ++this.round;
    el(box, '#share-photo').hidden = !photosOf(line).length; this.offer(false, false); this.tell('이미지를 만들고 있어요.'); if (!box.open) box.showModal();
    try {
      await new Promise(done => setTimeout(done, 40));                    // the dialog first
      const c = await sharePicture(this.scene, this.mine, line), blob = await new Promise<Blob | null>(done => c.toBlob(done, 'image/jpeg', 0.92));
      if (!blob) throw new Error('no picture');
      if (round !== this.round || !box.open) return;
      this.file = new File([blob], 'saehae-hanjul.jpg', { type: 'image/jpeg' });
      let canSend = false; try { canSend = !!navigator.canShare?.({ files: [this.file] }); } catch { /* then not */ }
      const can = abilities(navigator.userAgent, navigator.maxTouchPoints > 0, canSend);
      // apps hand a pressed picture on to the phone only when it is not a blob
      this.url = can.inApp ? c.toDataURL('image/jpeg', 0.92) : URL.createObjectURL(blob);
      image.src = this.url; await image.decode(); if (round !== this.round) return;
      const { title } = this.scene.panels.find(p => p.key === line.spot.panel)!;
      image.alt = `${NAME}. ${line.text ? `‘${line.text}’라고 쓴 종이가` : '사진 스티커가'} ‘${title}’ 그림의 한 조각이 된 이미지`; image.hidden = false;
      this.offer(can.send, can.save); this.tell(can.inApp ? HOLD : can.save ? '' : '‘보내기’에서 사진으로 저장할 수도 있어요.');
      el(box, can.send ? '#share-send' : can.save ? '#share-save' : '#share-close').focus({ preventScroll: true });
    } catch (e) {
      console.warn(e); if (round === this.round && box.open) this.tell('이미지를 만들지 못했어요. 닫고 다시 눌러 주세요.');
    }
  }

  private offer(send: boolean, save: boolean) { el(this.box, '#share-send').hidden = !send; el(this.box, '#share-save').hidden = !save; }
  private tell(text: string) { el(this.box, '#share-words').textContent = text; }

  private async send() {
    if (!this.file) return;
    // only the picture: with words beside it some apps drop the picture
    try { await navigator.share({ files: [this.file] }); }
    catch (e) { if ((e as DOMException).name !== 'AbortError') { this.offer(false, false); this.tell(HOLD); el(this.box, '#share-close').focus(); } }
  }

  private save() {
    if (!this.file) return;
    const a = document.createElement('a'); a.href = this.url; a.download = this.file.name; this.box.append(a); a.click(); a.remove();
    this.tell('이미지를 내려받았어요. 안 보이면 이미지를 길게 누르거나 화면을 캡처해 주세요.');
  }

  /** Nothing of it is kept. */
  private clear() {
    this.round++; const image = el<HTMLImageElement>(this.box, '#share-image'); image.hidden = true; image.removeAttribute('src');
    if (this.url.startsWith('blob:')) { const { url } = this; setTimeout(() => URL.revokeObjectURL(url), 1000); }
    this.url = ''; this.file = undefined;
  }
}
const HOLD = '이미지를 길게 눌러 저장해 주세요. 메뉴가 안 나오면 화면을 캡처해도 돼요.';
