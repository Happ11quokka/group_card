/**
 * The tables, as steps. Every database runs each step once, in this order, when the server starts. A step that is on `village` is never
 * changed or removed, a new one goes to the end. It only adds: after going back to an earlier deployment the older server has to get
 * along with the newer tables.
 */
export const STEPS: string[] = [
  // Everything that is kept about a line, and nothing about who wrote it but two hashes. `at` in ms. Only server/lines.ts reads and
  // writes it. The place on the wall comes with its own step (#21).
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
];
