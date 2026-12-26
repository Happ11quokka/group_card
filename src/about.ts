// The slip about this work: what is invented, where the visitor's lines stay, what was made with generative AI, and the
// switch that keeps the pictures still. It opens from the note about the examples, so the first screen has nothing more on it.
import './about.css';
import type { Calm } from './calm';
import { el } from './compose/scene';

const HTML = `
  <h2>작품 안내</h2>
  <h3>벽에 붙은 글</h3>
  <p>내 글 말고는 모두 이렇게 참여한다고 보여 주려고 지어낸 예시예요. 실제 민원이나 실제 기관 이야기가 아니에요.</p>
  <h3>내가 쓴 글과 사진</h3>
  <p>이 브라우저에만 저장돼요. 서버로 보내지 않아서 다른 사람은 볼 수 없고, 민원으로 접수되지도 않아요. 붙인 종이를 누르고 ‘떼어 내기’를, 두루마리에서는 글 옆의 ‘지우기’를 고르면 지워져요.</p>
  <h3>그림, 영상, 소리, 예시 글</h3>
  <p>여섯 폭 그림과 움직이는 영상, 문이 열리는 장면, 스티커와 도장, 종이와 압정, 두루마리, 음악과 효과음, 예시 글까지 모두 <b>생성형 AI로 만들었어요.</b></p>
  <p><a href="${import.meta.env.BASE_URL}licenses.html" target="_blank" rel="noopener">글꼴과 라이브러리 라이선스 보기</a></p>
  <label class="about-still"><input type="checkbox" role="switch" id="still"><i aria-hidden="true"></i><span>움직임 줄이기</span></label>
  <button type="button" class="main" id="about-close">닫기</button>`;

export class About {
  private box = document.createElement('dialog');

  constructor(app: HTMLElement, opener: HTMLElement, calm: Calm) {
    const { box } = this;
    box.className = 'about'; box.innerHTML = HTML; box.setAttribute('aria-label', '작품 안내'); app.append(box);
    const check = el<HTMLInputElement>(box, '#still');
    opener.onclick = () => { check.checked = calm.on; check.disabled = calm.given; box.showModal(); box.scrollTop = 0; el(box, '#about-close').focus({ preventScroll: true }); };
    check.onchange = () => calm.turn(check.checked);
    el(box, '#about-close').onclick = () => box.close();
    // a touch beside the slip closes it as well; Escape is meant for the slip alone, not for a paper in the hand behind it
    box.onclick = e => { if (e.target === box) box.close(); };
    box.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation(); });
  }
}
