/**
 * The tables, as steps. Every database runs each step once, in this order, when the server starts. A step that is on `village` is never
 * changed or removed, a new one goes to the end. It only adds: after going back to an earlier deployment the older server has to get
 * along with the newer tables.
 */
export const STEPS: string[] = [];
