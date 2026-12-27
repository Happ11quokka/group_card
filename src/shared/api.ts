// What the pages and the server say to each other. Both sides import this file; it holds types and fixed words only.
// The table at the end names every address.
import type { Mind, PaperKey, Sticker } from '../line';

/** waiting: only its writer sees it, which happens only while the admin approves every line (REVIEW_FIRST). shown: everybody does. hidden: reported or refused, only its writer is told. */
export type Status = 'waiting' | 'shown' | 'hidden';
export type PublicForm = 'memo' | 'postcard';

export interface PublicLine {
  id: string; text: string; mind?: Mind; paper: PaperKey; form: PublicForm; stickers: Sticker[];
  /** the line this one goes on from, if that one is still shown */
  replyTo?: string;
  /** what that line says */
  replyText?: string;
  /** which folding screen, from 1, and which place on it: an index into src/data/slots.json. Every line has both, unless it is hidden */
  screen?: number; slot?: number;
  /** how many devices said "나도요" */
  metoo: number;
  /** ms */
  at: number;
}
/** The writer's own view of a line. */
export interface OwnLine extends PublicLine { status: Status }

/** paused: by the admin, or because something the page about personal data has to say is not set */
export type Closed = 'before' | 'after' | 'paused';

/** whether lines are taken, and what only the server knows for /privacy/ */
export interface Taking {
  /** new lines are taken right now */
  open: boolean;
  /** why not, when `open` is false */
  closed?: Closed;
  /** ms; without `from` it began with the server */
  from?: number; until: number;
  /** the mail address of the maker, and where the lines are kept */
  contact?: string; storedIn?: string;
}
export interface State extends Taking {
  /** how many lines everybody can read, and how many 나도요 those have together */
  lines: number; metoo: number;
  /**
   * Folding screens, counted from 1, by what everybody can read and never by lines that wait. `filling`: the first one that is not full, which
   * is the one to show without being asked for another. `screens`: those with at least one line. `full`: those with a line on every place.
   */
  filling: number; screens: number[]; full: number[];
  /** how many places each has */
  perScreen: number;
}
/** what everybody can read on one folding screen, in the order of the places */
export interface ScreenLines { screen: number; lines: PublicLine[] }

export interface NewLine {
  text: string; mind?: Mind; paper: PaperKey; form: PublicForm; stickers: Sticker[]; replyTo?: string;
  /**
   * Made by the page for every line (`post` in client.ts), at random and never shown to others. Whoever has it can see and take back the line; the
   * server keeps only a hash of it. The same key again gives the line that is there already, so a lost answer costs nothing:
   * the page has the key before it sends anything.
   */
  key: string;
}

/** Why no lines are taken: the server refuses with these words, and a page says them before anybody has written in vain. */
export const CLOSED: Record<Closed, string> = {
  before: '아직 글을 받기 전이에요. 조금 뒤에 다시 와 주세요.', after: '글 받는 기간이 끝났어요. 붙어 있는 글은 계속 읽을 수 있어요.',
  paused: '지금은 글 받기를 잠시 멈췄어요. 붙어 있는 글은 계속 읽을 수 있어요.',
};

/** so many keys in one question for one's own lines */
export const MOST_KEYS = 50;
/** the lines of the keys that were sent, in the same order; null: there is none with this key */
export interface Mine { lines: (OwnLine | null)[] }

/** newest first; `next` goes into `before` for the following page */
export interface Page { lines: PublicLine[]; next?: string; /** all that fit the question, not only these */ total: number }
/** `q`: words that all have to be in the line, also inside longer ones, and #topics */
export interface Query { q?: string; mind?: Mind; before?: string; limit?: number }

export const REASONS = ['개인정보', '욕설이나 비하', '광고', '다른 이유'] as const;
export type Reason = typeof REASONS[number];
/** `hidden` false: the admin has shown it again after an earlier report, and it stays */
export interface Reported { hidden: boolean }
/** how many there are now */
export interface Metoo { metoo: number }

export type Problem = 'text' | 'closed' | 'too-many' | 'missing' | 'not-allowed' | 'invalid' | 'server';
/** `message` is plain Korean and can be shown as it is. `marks` are string indexes in the text that was sent. */
export interface Failure { error: Problem; message: string; marks?: { from: number; to: number }[]; /** with `too-many`: seconds until there is room again */ wait?: number }

/** `reports`: newest first, kept after the decision. `reported`: hidden by one of them, and the admin has not decided yet */
export interface AdminLine extends OwnLine { reported: boolean; /** the state of the line this one answers. The admin reads its words (`replyText`) whatever that is; nobody else does */ front?: Status; /** how many lines of the same device can be hidden with it at once: those that wait, and without `reviewFirst` also the shown ones; this one too if it does */ alike: number; reports: { reason: Reason; at: number }[] }
/** what the admin looks through: the lines of one state, or those that a report has hidden and that are not decided yet */
export type Pile = Status | 'reported';
/** newest first, as in `Page`; `waiting` and `reported`: how many of these are not looked at yet, whichever list this is */
export interface AdminPage { lines: AdminLine[]; next?: string; waiting: number; reported: number; /** new lines wait for the admin; else everybody sees them at once */ reviewFirst: boolean }
/** how many lines of one device were hidden */
export interface Alike { hidden: number }
/** `paused`: the switch, also when lines are not taken for another reason. `why`: what is missing before they can be, in plain Korean */
export interface AdminState extends Taking { paused: boolean; why?: string }

/*
  GET    /api/health                                        { ok: true }, or 500 without the database
  GET    /api/state                                         State
  POST   /api/lines                NewLine  X-Device        201 OwnLine, 200 when the key was there already
  GET    /api/lines?q&mind&before&limit                     Page
  GET    /api/lines/:id            [X-Line-Key]             PublicLine, or OwnLine with the key
  GET    /api/screens/:screen                               ScreenLines
  DELETE /api/lines/:id            X-Line-Key               204; `not-allowed` with another key, `missing` when it is gone
  PUT    /api/lines/:id/metoo      X-Device                 Metoo; `not-allowed` for one's own line, `missing` unless it is shown, `closed` when lines are not taken
  DELETE /api/lines/:id/metoo      X-Device                 Metoo, at any time
  POST   /api/lines/:id/report     { reason }  X-Device     Reported, at any time; `missing` unless it is shown or was just reported
  POST   /api/mine                 { keys }                 Mine: the writer's own lines, 50 keys at most
  POST   /api/admin/login          { password }             204, cookie: HttpOnly, SameSite=Strict, Path=/api/admin, Secure in public
  POST   /api/admin/logout                                  204
  GET    /api/admin/lines?status&before                     AdminPage of a Pile, the waiting ones without `status`
  POST   /api/admin/lines/:id      { status: 'shown' | 'hidden' }   AdminLine
  POST   /api/admin/lines/:id/alike                         Alike: hides all lines of the device this line came from, with `reviewFirst` only the waiting ones
  GET    /api/admin/writing                                 AdminState
  POST   /api/admin/writing        { on?: boolean, lastDay?: '2027-02-07' }   AdminState, at once; `closed` while `why` stands in the way
  Below /api/admin `not-allowed` means: sign in (again), and `closed`: this server has no password for the admin.

  Everything that goes wrong answers with a Failure and a fitting status code (server/refuse.ts).
*/
