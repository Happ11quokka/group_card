// The slip about this work: whose it is, what is invented or real, where the visitor's lines stay, what was made with generative AI, and the
// switch that keeps the pictures still. One press opens it, so the first screen has nothing more on it.
import './about.css';
import { beside } from './beside';
import type { Calm } from './calm';
import { el } from './compose/scene';
import { PANELS } from './data/panels';

const LICENSES = `<a href="${import.meta.env.BASE_URL}licenses.html" target="_blank" rel="noopener">글꼴과 라이선스 보기</a>`;
/** the same six pictures hang in the demo and on the public wall */
const SIX = `
  <details class="six"><summary>여섯 그림의 뜻 보기</summary>
  <p>첫 그림은 조선 시대에 임금의 자리 뒤에 두던 ‘일월오봉도’에서 가져왔어요. 그 자리를 이제 우리의 한 줄이 채워요.</p>
  <dl>${PANELS.map(({ title, means }) => `<dt>${title} <b>${means.word}</b></dt><dd>${means.says}</dd>`).join('')}</dl></details>`;
/** what there is to say in the demo */
const DEMO = `
  <h3>벽에 붙은 글</h3>
  <p>내 글 말고는 모두 지어낸 예시예요. 실제 민원이나 기관 이야기가 아니에요.</p>
  <h3>내가 쓴 글과 사진</h3>
  <p>쓰던 글까지 이 브라우저에만 저장돼요. 다른 사람은 볼 수 없고, 민원으로 접수되지도 않아요. 벽에서는 ‘떼어 내기’로, 두루마리에서는 ‘지우기’로 지워요.</p>${SIX}
  <h3>만든 방법</h3>
  <p>그림과 영상, 스티커와 도장, 종이와 압정, 두루마리, 음악과 효과음, 예시 글까지 <b>생성형 AI로 만들었어요.</b> ${LICENSES}</p>`;
/** and on the public wall */
export const PUBLIC = `
  <h3>여기는 어떤 곳인가요?</h3>
  <p>개인이 만든 공모전 출품작이에요. <b>민원을 접수하는 곳이 아니에요.</b></p>
  <h3>벽에 붙은 글</h3>
  <p>모두 방문자가 쓴 글이에요. 자동 검사를 통과한 글만 보여요. 신고가 들어온 글은 운영자가 볼 때까지 가려요. <a href="/privacy/">개인정보 안내</a></p>${SIX}
  <h3>만든 방법</h3>
  <p>그림과 영상, 스티커와 도장, 종이는 <b>생성형 AI로 만들었어요.</b> ${LICENSES}</p>`;
const html = (words: string) => `
  <h2>작품 안내</h2>${words}
  <label class="about-still"><input type="checkbox" role="switch" id="still"><i aria-hidden="true"></i><span>움직임 줄이기</span></label>
  <button type="button" class="main" id="about-close">닫기</button>`;

export class About {
  private box = document.createElement('dialog');

  constructor(app: HTMLElement, opener: HTMLElement, calm: Calm, words = DEMO) {
    const { box } = this;
    box.className = 'about'; box.innerHTML = html(words); box.setAttribute('aria-label', '작품 안내'); app.append(box);
    const check = el<HTMLInputElement>(box, '#still');
    opener.onclick = () => { check.checked = calm.on; check.disabled = calm.given; for (const d of box.querySelectorAll('details')) d.open = false; box.showModal(); box.scrollTop = 0; el(box, '#about-close').focus({ preventScroll: true }); };
    check.onchange = () => calm.turn(check.checked);
    el(box, '#about-close').onclick = () => box.close();
    // a touch beside the slip closes it as well; Escape is meant for the slip alone, not for a paper in the hand behind it
    box.onclick = e => { if (beside(box, e)) box.close(); };
    box.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation(); });
  }
}
