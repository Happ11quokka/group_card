// Everything the server is told from outside, read once at the start. Whatever is missing or wrong is said all at once, and then the
// server does not start: a wall that forgets what people wrote, or takes lines at the wrong time, is worse than none.

/** new lines are taken from `from` on and before `until`, in ms */
export interface Season { from?: number; until: number }
export interface Config {
  port: number; host?: string;
  /** `folder`: where PGlite keeps its files; without it everything is gone at the end */
  database: { url: string; /** ms to go on trying at the start */ patience: number } | { folder?: string };
  /** mixed into every hash of a device number or a key */
  secret: string;
  /** without it nobody can be the admin */
  adminPassword?: string;
  /** the browser gives cookies back over https only */
  secure: boolean;
  /** what the server starts with; the admin can change the end while it runs (writing.ts) */
  season: Season;
  /** For /privacy/: the mail address of the maker, and where the database is, in Korean. Without both no lines are taken. */
  contact?: string; storedIn?: string;
  /** the header in which the proxy in front of the server says who is asking; without it the connection itself says so */
  addressHeader?: string;
  /** A new line is seen by nobody but its writer until the admin approves it. Otherwise everybody sees it as soon as it has passed the automatic check. */
  reviewFirst: boolean;
  /** search engines may list the public pages */
  searchable: boolean;
}

export class Misconfigured extends Error {
  constructor(reasons: string[]) { super(`설정이 맞지 않아 서버를 시작하지 않아요.\n${reasons.map(r => `- ${r}`).join('\n')}`); }
}

/** The end of Seollal 2027 in Korea. */
const UNTIL = '2027-02-08T00:00:00+09:00';

export function readConfig(env: Record<string, string | undefined>): Config {
  const wrong: string[] = [], given = (name: string) => env[name]?.trim() || undefined;
  // Only who says so gets the small database and the well-known secret. A forgotten NODE_ENV counts as the public server.
  const trying = env.NODE_ENV === 'development' || env.NODE_ENV === 'test';

  const url = given('DATABASE_URL');
  if (!url && !trying) wrong.push('DATABASE_URL이 없어요. 방문자의 글을 저장할 Postgres 주소를 넣어 주세요. (내 컴퓨터에서 볼 때는 npm run dev)');
  if (url && !/^postgres(ql)?:\/\//.test(url)) wrong.push('DATABASE_URL이 postgres:// 로 시작하지 않아요.');           // never print it, there is a password in it

  const secret = given('SECRET') ?? (trying ? 'nobody writes anything real here' : '');
  if (secret.length < 32) wrong.push('SECRET이 없거나 32자보다 짧아요.');

  const port = Number(given('PORT') ?? 8080);
  if (!Number.isInteger(port) || port < 0 || port > 65535) wrong.push('PORT가 올바른 번호가 아니에요.');

  const time = (name: string, usual?: string) => {
    const text = given(name) ?? usual; if (!text) return undefined;
    // without the offset it would be read in the time zone of the server, nine hours off
    const ms = /T.*(Z|[+-]\d\d:\d\d)$/.test(text) ? Date.parse(text) : NaN;
    if (Number.isNaN(ms)) wrong.push(`${name}을 읽을 수 없어요. 2027-02-08T00:00:00+09:00 처럼 시간대까지 적어 주세요.`);
    return ms;
  };
  const from = time('OPEN_FROM'), until = time('OPEN_UNTIL', UNTIL)!;
  if (from !== undefined && from >= until) wrong.push('OPEN_FROM이 OPEN_UNTIL보다 늦어요.');

  // written on a page for everybody, so a slip of the pen would cost the only way to reach the maker
  const contact = given('CONTACT'); if (contact && !/^[^\s@<>"?&]+@[^\s@<>"?&]+\.[^\s@<>"?&]+$/.test(contact)) wrong.push('CONTACT가 메일 주소가 아니에요. name@example.com 처럼 주소만 적어 주세요.');
  // Railway writes X-Real-IP itself and drops what a visitor sent under that name; on its private network, or on another host, anybody can
  // forge it. So it counts only there, unless ADDRESS_HEADER says otherwise.
  const addressHeader = given('ADDRESS_HEADER') ?? (given('RAILWAY_PROJECT_ID') && 'X-Real-IP');
  if (addressHeader && !/^[\w-]+$/.test(addressHeader)) wrong.push('ADDRESS_HEADER가 헤더 이름이 아니에요.');

  // a database that starts again together with this server needs a moment
  const patience = Number(given('DATABASE_PATIENCE') ?? 60); if (!(patience >= 0 && patience <= 600)) wrong.push('DATABASE_PATIENCE가 0에서 600 사이의 초가 아니에요.');
  const reviewFirst = given('REVIEW_FIRST') ?? '0'; if (!/^[01]$/.test(reviewFirst)) wrong.push('REVIEW_FIRST는 1(운영자가 승인한 글만 보임)이나 0이에요.');
  const searchable = given('SEARCHABLE') ?? '0'; if (!/^[01]$/.test(searchable)) wrong.push('SEARCHABLE은 1(검색에 나와도 됨)이나 0이에요.');

  if (wrong.length) throw new Misconfigured(wrong);
  return { port, host: given('HOST'), database: url ? { url, patience: patience * 1000 } : { folder: given('DATABASE_FOLDER') }, secret, adminPassword: given('ADMIN_PASSWORD'), secure: !trying,
    season: { from, until }, contact, storedIn: given('STORED_IN'), addressHeader, reviewFirst: reviewFirst === '1', searchable: searchable === '1' };
}
