// The film over the picture of the first page, for those windows that have one: data-film-wide and data-film-tall in index.html.
// It is asked for only when things may move and nobody has to save data. The picture stays until the film really plays, and comes back when it does not.
import type { Calm } from '../calm';

/** as in index.html and front.css */
const WIDE = matchMedia('(min-aspect-ratio: 4/5)');

export function film(view: HTMLElement, world: HTMLElement, calm: Calm) {
  const saving = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  let video: HTMLVideoElement | undefined;
  const choose = () => {
    const address = calm.on || saving() ? '' : (WIDE.matches ? view.dataset.filmWide : view.dataset.filmTall) ?? '';
    if ((video?.getAttribute('src') ?? '') === address) return;
    video?.pause(); video?.removeAttribute('src'); video?.remove(); video = undefined; view.classList.remove('playing'); if (!address) return;
    const v = video = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.preload = 'auto'; v.ariaHidden = 'true'; v.tabIndex = -1; v.setAttribute('src', address);
    v.onplaying = () => view.classList.toggle('playing', v === video); v.onerror = () => { if (v === video) view.classList.remove('playing'); };
    world.append(v); v.play().catch(() => { /* not allowed to by itself, as when a phone saves its battery: then the picture */ });
  };
  calm.onChange(choose); WIDE.addEventListener('change', choose); choose();
}
