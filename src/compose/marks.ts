import type { Tagged } from '../topics';

/**
 * What stands out in the words of a text box: a layer under it repeats its words, invisible but for the marks where
 * something has to be mended, and for the lines under topics.
 */
export function markWords(layer: HTMLElement, box: HTMLTextAreaElement, marks: { from: number; to: number }[] = [], topics: Tagged[] = []) {
  const text = box.value; let at = 0;
  box.setAttribute('aria-invalid', String(!!marks.length));
  const spans = [...marks.map(m => ({ ...m, as: 'mark' })), ...topics.filter(t => !marks.some(m => m.from < t.to && m.to > t.from)).map(t => ({ from: t.from, to: t.to, as: 'u' }))].sort((a, b) => a.from - b.from);
  layer.replaceChildren(...spans.flatMap(m => {
    const mark = document.createElement(m.as), before = text.slice(at, m.from); mark.textContent = text.slice(m.from, at = m.to);
    return [before, mark];
  }), text.slice(at));
}
