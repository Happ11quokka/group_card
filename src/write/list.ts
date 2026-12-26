// A list that comes in parts, newest first: what everybody can read, or what the admin has to look at.
export interface Part<T> { lines: T[]; next?: string }

export class List<T> {
  private next: string | undefined;
  /** counts the lists that were begun, so that a late answer to an earlier one is not mixed into this one */
  private turn = 0;
  /** why a later part did not come; it stands right behind the button that asked for it, and the button asks again */
  private trouble = document.createElement('p');

  /** `more` is a button behind the list. `failed`: with `at` it was a later part, and what is wrong is said there */
  constructor(private box: HTMLElement, private more: HTMLButtonElement, private get: (before?: string) => Promise<Part<T>>, private show: (line: T) => HTMLElement, private failed: (e: unknown, at?: HTMLElement) => void) {
    this.trouble.className = 'wrong'; this.trouble.setAttribute('role', 'alert');
    more.onclick = () => void this.load();
  }

  /** From the beginning, also to look again. What is there stays until the new one has come. */
  begin() { this.turn++; this.next = undefined; return this.load(true); }

  /** true: it came */
  private async load(first = false): Promise<boolean> {
    const turn = this.turn; if (!first && this.more.ariaDisabled === 'true') return false;
    this.more.ariaDisabled = 'true'; this.trouble.textContent = ''; if (first) this.trouble.remove(); else this.more.after(this.trouble);          // there before its words, or screen readers may miss them
    try {
      const { lines, next } = await this.get(first ? undefined : this.next); if (turn !== this.turn) return false;
      const items = lines.map(this.show), focused = !first && document.activeElement === this.more; this.next = next;
      if (first) this.box.replaceChildren(...items); else this.box.append(...items);
      this.more.hidden = !next; this.trouble.remove();
      // whoever reads with the keyboard goes on with the first new line, not behind all of them
      if (focused && items[0]) { items[0].tabIndex = -1; items[0].focus(); }
      return true;
    } catch (e) { if (turn === this.turn) { if (first) this.more.hidden = true; this.failed(e, first ? undefined : this.trouble); } return false; }
    finally { if (turn === this.turn) this.more.ariaDisabled = 'false'; }
  }
}
