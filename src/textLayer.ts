// The wall as text. Screen readers read it, the browser tests look things up in it, and it lies
// exactly over the drawn paper, so touching a note with a screen reader finds the right one.
import { PANEL, type Sheet } from './layout';
import type { Camera } from './camera';
import type { SampleLine } from './data/samples';
import type { Written } from './wall/writing';

const PX = 100;                                    // CSS px per panel unit before scaling

export class TextLayer {
  private stage = '';
  constructor(private box: HTMLElement, private list: HTMLElement, private picture: HTMLElement, private status: HTMLElement, private picName: string) {
    box.style.width = `${PANEL.w * PX}px`; box.style.height = `${PANEL.h * PX}px`;
  }

  show(sheets: Sheet[], written: Written[], lines: SampleLine[], alt: string) {
    this.picture.setAttribute('aria-label', alt);
    const seen = new Set<number>();
    this.list.replaceChildren(...written.map(({ sheet, line, size }) => {
      const s = sheets[sheet], li = document.createElement('li');
      li.textContent = lines[line].text;
      li.style.cssText = `left:${(s.x - s.w / 2) * PX}px;top:${(PANEL.h - s.y - s.h / 2) * PX}px;width:${s.w * PX}px;height:${s.h * PX}px;font-size:${size * PX}px`;
      if (seen.has(line)) li.setAttribute('aria-hidden', 'true');      // repeats are only read once
      seen.add(line);
      return li;
    }));
  }

  update(camera: Camera) {
    const k = camera.pxPerUnit, v = camera.view;
    this.box.style.transform = `translate(${camera.width / 2 - v.x * k}px, ${camera.height / 2 - (PANEL.h - v.y) * k}px) scale(${k / PX})`;
    const far = camera.far, stage = far < 0.3 ? '한 줄을 읽을 수 있는 거리예요.'
      : far < 0.9 ? '종이들이 그림으로 모이고 있어요.' : `${this.picName} 그림 한 폭이 보여요.`;
    if (stage !== this.stage) { this.stage = stage; this.status.textContent = stage; }
  }
}
