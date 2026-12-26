/** A press on the dark around an open dialog, and not on its own edge or on the scrollbar, which count as the dialog as well. */
export function beside(box: HTMLElement, { target, clientX: x, clientY: y }: MouseEvent) { const r = box.getBoundingClientRect(); return target === box && (x < r.left || x >= r.right || y < r.top || y >= r.bottom); }
