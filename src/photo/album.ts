// Where this browser keeps the visitor's photos. By itself, so that a page without photos can throw them away too.
/** A drawer of picture files under keys in IndexedDB; every call works, or says that it did not. */
export class Album {
  private opened?: Promise<IDBDatabase>;
  private drawer = 'photos';
  /** `name`: the demo and the public pages each have their own, see "저장 공간" in docs/phase2.md */
  constructor(private name = 'saehae-hanjul') {}

  async exists() { try { return !indexedDB.databases || (await indexedDB.databases()).some(d => d.name === this.name); } catch { return false; } }

  private open() {
    return this.opened ??= new Promise<IDBDatabase>((ok, no) => {
      const r = indexedDB.open(this.name, 1); r.onupgradeneeded = () => { r.result.createObjectStore(this.drawer); };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); this.opened = undefined; }; ok(r.result); }; r.onerror = r.onblocked = () => no(r.error);
    }).catch(e => { this.opened = undefined; throw e; });
  }
  private async run<T>(mode: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    const db = await this.open();
    return new Promise((ok, no) => {
      const t = db.transaction(this.drawer, mode), r = what(t.objectStore(this.drawer));
      t.oncomplete = () => ok(r ? r.result : undefined); t.onabort = t.onerror = () => no(t.error);
    });
  }

  // bytes, not a Blob: some versions of Safari lose Blobs that are kept
  async put(key: string, file: Blob): Promise<boolean> {
    try { const bytes = await file.arrayBuffer(); await this.run('readwrite', s => s.put({ type: file.type, bytes }, key)); return true; } catch { return false; }
  }
  async get(key: string): Promise<Blob | undefined> {
    try { const f = await this.run<{ type: string; bytes: ArrayBuffer }>('readonly', s => s.get(key)); return f && new Blob([f.bytes], { type: f.type }); } catch { return undefined; }
  }
  async remove(keys: string[]) { try { if (keys.length) await this.run('readwrite', s => { keys.forEach(k => s.delete(k)); }); } catch { /* gone at the next visit */ } }
  async sweep(needed: Set<string>) { try { const all = await this.run('readonly', s => s.getAllKeys()); await this.remove((all ?? []).map(String).filter(k => !needed.has(k))); } catch { /* next time */ } }
}
