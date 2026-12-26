// The way from one's own line to where the government takes proposals. Nothing is sent from here: the words are copied and that place opens
// in a new window, where the visitor signs in with the real name and hands them in.

export const PROPOSALS = 'https://www.modu.go.kr/front/propseTalk/govInnovPage.do?menu_id=807';
/** for whoever wants an own case settled instead of a rule changed */
const PETITIONS = 'https://www.epeople.go.kr/';

function part<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text = '') { const e = document.createElement(tag); e.className = name; e.textContent = text; return e; }
/** A link that leaves this page open. */
export function outside(text: string, href: string) { const a = part('a', 'outside', `${text} (새 창)`); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }

/** What everybody has to know before. `way` stands in the middle: the button, or whatever else leads there. */
export const proposalNotes = (...way: HTMLElement[]) => [
  part('p', '', '여기 쓴 글은 자동으로 접수되지 않아요. 정부혁신 국민제안에 직접 내야 하고, 그곳에서 실명인증이 필요해요.'), ...way,
  part('p', '', '내가 겪은 일을 해결해 달라는 민원은 국민신문고에 내 주세요.'), outside('국민신문고 열기', PETITIONS),
];
export const whatItDoes = () => part('p', '', '‘정부에 정식으로 제안하기’를 누르면 글이 복사되고 그곳이 새 창으로 열려요.');

/** At once, while the press still counts as one: after waiting for the newer way some browsers refuse to open a window. */
function copyNow(text: string, button: HTMLElement) {
  const box = part('textarea', 'copying'), back = document.activeElement; box.value = text; box.readOnly = true; (button.closest('dialog') ?? document.body).append(box); box.select();          // behind an open dialog nothing can be selected
  box.setSelectionRange(0, text.length);
  try { return document.execCommand('copy'); } catch { return false; } finally { box.remove(); if (back instanceof HTMLElement) back.focus({ preventScroll: true }); }
}
async function copy(text: string, button: HTMLElement) { if (copyNow(text, button)) return true; try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }

/** The button for these words, and what is said below it once it was pressed. `words`: the id of what it belongs to. */
export function proposal(text: string, words: string) {
  const button = part('button', 'propose', '정부에 정식으로 제안하기'), answer = part('div', 'proposed'), say = part('p', ''), more = part('div', ''); say.setAttribute('role', 'status'); answer.append(say, more);
  button.type = 'button'; button.setAttribute('aria-describedby', words);
  button.onclick = async () => {
    if (await copy(text, button)) {
      say.textContent = '글을 복사했어요. 새로 열린 정부혁신 국민제안에 붙여 넣어 주세요.'; more.replaceChildren(outside('안 열렸으면 여기를 눌러 열기', PROPOSALS));      // whether it opened cannot be known
      window.open(PROPOSALS, '_blank', 'noopener,noreferrer'); return;
    }
    // first the words, then the window: over there they could no longer be fetched
    const label = part('label', '', '복사할 글'), box = part('textarea', ''); box.readOnly = true; box.rows = 3; box.value = text; box.onfocus = () => box.select(); label.append(box);
    say.textContent = '이 브라우저에서는 저절로 복사되지 않아요. 아래 글을 직접 복사한 다음 정부혁신 국민제안을 열어 주세요.'; more.replaceChildren(label, outside('정부혁신 국민제안 열기', PROPOSALS)); box.focus();
  };
  return { button, answer };
}
