// What the pages and the server say to each other. Both sides import this file; it holds types and limits only.
import type { Mind, PaperKey, Sticker } from '../line';

/** waiting: only its writer sees it. shown: everybody does. hidden: reported or refused, only its writer is told. */
export type Status = 'waiting' | 'shown' | 'hidden';
export type PublicForm = 'memo' | 'postcard';

export interface PublicLine {
  id: string; text: string; mind?: Mind; paper: PaperKey; form: PublicForm; stickers: Sticker[];
  /** the line this one goes on from, if that one is still shown */
  replyTo?: string;
  /** which folding screen, from 1, and which place on it: an index into src/data/slots.json */
  screen: number; slot: number;
  /** how many devices said "나도요" */
  metoo: number;
  /** ms */
  at: number;
}
/** The writer's own view of a line. */
export interface OwnLine extends PublicLine { status: Status }

export interface State {
  /** new lines are taken right now */
  open: boolean;
  /** why not, when `open` is false */
  closed?: 'before' | 'after' | 'paused';
  /** ms */
  from: number; until: number;
  /** shown lines, and all their "나도요" together */
  lines: number; metoo: number;
  screens: number; perScreen: number;
  contact?: string;
}

export interface NewLine {
  text: string; mind?: Mind; paper: PaperKey; form: PublicForm; stickers: Sticker[]; replyTo?: string;
  /** made by the page for every line; sending the same one twice gives the same line back */
  once: string;
}
/** `key` is told only here. Whoever has it can take the line back. */
export interface Posted { line: OwnLine; key: string }

/** newest first; `next` goes into `before` for the following page */
export interface Page { lines: PublicLine[]; next?: string; total: number }
export interface Query { q?: string; mind?: Mind; before?: string; limit?: number }

export const REASONS = ['개인정보', '욕설이나 비하', '광고', '다른 이유'] as const;
export type Reason = typeof REASONS[number];

export type Problem = 'text' | 'closed' | 'too-many' | 'missing' | 'not-allowed' | 'invalid' | 'server';
/** `message` is plain Korean and can be shown as it is. `marks` are string indexes in the text that was sent. */
export interface Failure { error: Problem; message: string; marks?: { from: number; to: number }[] }

export interface AdminLine extends OwnLine { reports: { reason: Reason; at: number }[] }

/*
  GET    /api/state                                         State
  GET    /api/screens/:screen                               { screen, lines: PublicLine[] }   shown lines of one folding screen
  GET    /api/lines?q&mind&before&limit                     Page
  GET    /api/lines/:id            [X-Line-Key]             PublicLine, or OwnLine with the key
  POST   /api/lines                NewLine  X-Device        201 Posted
  DELETE /api/lines/:id            X-Line-Key               204
  PUT    /api/lines/:id/metoo      X-Device                 { metoo }
  DELETE /api/lines/:id/metoo      X-Device                 { metoo }
  POST   /api/lines/:id/report     { reason }  X-Device     204
  POST   /api/admin/login          { password }             204, httpOnly cookie
  POST   /api/admin/logout                                  204
  GET    /api/admin/lines?status&before                     { lines: AdminLine[]; next?; waiting: number }
  POST   /api/admin/lines/:id      { status: 'shown' | 'hidden' }   AdminLine
  POST   /api/admin/writing        { on: boolean }          State
  Everything else that goes wrong answers with a Failure and a fitting status code.
*/
