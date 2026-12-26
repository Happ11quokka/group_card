import type { Context } from 'hono';
import type { Failure } from '../src/shared/api';

const STATUS = { invalid: 400, 'not-allowed': 403, missing: 404, closed: 409, text: 422, 'too-many': 429, server: 500 } as const;
/** The one way to say no: `message` is plain Korean and is shown as it is. */
export const refuse = (c: Context, failure: Failure) => c.json(failure, STATUS[failure.error], failure.wait ? { 'Retry-After': String(failure.wait) } : undefined);
/** Too much at once; `wait` in ms. */
export const slowDown = (message: string, wait: number): Failure => ({ error: 'too-many', message, wait: Math.ceil(wait / 1000) });
