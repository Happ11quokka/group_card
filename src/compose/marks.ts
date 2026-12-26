// Marks what has to be mended right where it stands: a layer under a text box repeats its words, invisible but for the marks.
export function markWords(layer: HTMLElement, box: HTMLTextAreaElement, marks: { from: number; to: number }[] = []) {
  const text = box.value; let at = 0;
  box.setAttribute('aria-invalid', String(!!marks.length));
  layer.replaceChildren(...marks.flatMap(m => {
    const mark = document.createElement('mark'), before = text.slice(at, m.from); mark.textContent = text.slice(m.from, at = m.to);
    return [before, mark];
  }), text.slice(at));
}
