// Whether lines are taken now, and until when. What the admin has set counts, and before that what the server was started with. It is
// read from the database every time: so it holds at once, for every server that is running, and after the next start.
import type { AdminState, State } from '../src/shared/api';
import type { Config } from './config';
import type { Db } from './db';

interface Kept { paused?: boolean; until?: number }

export function openWriting(db: Db, { season, contact, storedIn }: Config) {
  // the page about personal data has to be complete before anybody writes
  const lacks = [!contact && 'CONTACT(문의를 받을 메일 주소)', !storedIn && 'STORED_IN(글이 저장되는 지역)'].filter(Boolean);
  const why = lacks.length ? `개인정보 안내에 적을 내용이 빠져 있어서 글을 받을 수 없어요. 서버 설정에 다음을 넣고 서버를 다시 시작해 주세요: ${lacks.join(', ')}` : undefined;

  return {
    /** why lines cannot be taken, whatever the admin wants; for the admin */
    why,
    async now(): Promise<Omit<State, 'lines'> & Pick<AdminState, 'paused' | 'why'>> {
      const kept: Kept = Object.fromEntries((await db.query<{ name: string; value: unknown }>('select name, value from settings')).map(r => [r.name, r.value]));
      const { from } = season, until = kept.until ?? season.until, paused = kept.paused ?? false, now = Date.now();
      const closed = from !== undefined && now < from ? 'before' : now >= until ? 'after' : paused || why ? 'paused' : undefined;
      return { open: !closed, closed, from, until, contact, storedIn, paused, why };
    },
    async set(kept: Kept) {
      await db.transaction(async q => { for (const [name, value] of Object.entries(kept)) if (value !== undefined) await q.query('insert into settings (name, value) values ($1, $2) on conflict (name) do update set value = excluded.value', [name, JSON.stringify(value)]); });
    },
  };
}
export type Writing = ReturnType<typeof openWriting>;
