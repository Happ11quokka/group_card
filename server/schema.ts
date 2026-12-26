/**
 * The tables, as steps. Every database runs each step once, in this order, when the server starts. A step that is on `village` is never
 * changed or removed, a new one goes to the end. It only adds: after going back to an earlier deployment the older server has to get
 * along with the newer tables.
 */
export const STEPS: string[] = [
  // Everything that is kept about a line, and nothing about who wrote it but two hashes. `at` in ms. Only server/lines.ts reads and
  // writes it.
  `create table lines (
    id text primary key,
    key_hash text not null unique,
    device_hash text not null,
    text text not null,
    mind text,
    paper text not null,
    form text not null,
    stickers jsonb not null,
    reply_to text references lines (id) on delete set null,
    status text not null default 'waiting' check (status in ('waiting', 'shown', 'hidden')),
    at bigint not null
  );
  create index lines_newest on lines (status, at desc, id desc);
  create index lines_answers on lines (reply_to);`,
  // The place on the wall (#21): places are counted on over all folding screens, from 0. A hidden line has none, but remembers the one it
  // had. Lines from before get theirs in the order in which they came.
  `alter table lines add column place int check (place >= 0);
  update lines set place = p.n from (select id, row_number() over (order by at, id) - 1 as n from lines where status <> 'hidden') p where p.id = lines.id;
  create unique index lines_places on lines (place) where status <> 'hidden';`,
  // What the admin has set while the server runs (server/writing.ts), and the way to find the same words from the same device.
  `create table settings (name text primary key, value jsonb not null);
  create index lines_by_device on lines (device_hash);`,
  // 나도요 and reports (#23), once for every line and device. The hash of the device is another one for every line, so nobody can tell from
  // these tables what else the same device has liked or reported. `reported`: a report has hidden the line and the admin has not decided yet.
  `create table metoos (line_id text not null references lines (id) on delete cascade, device_hash text not null, primary key (line_id, device_hash));
  create table reports (line_id text not null references lines (id) on delete cascade, device_hash text not null, reason text not null, at bigint not null, primary key (line_id, device_hash));
  alter table lines add column reported boolean not null default false;`,
];
