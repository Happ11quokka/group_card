/**
 * What a visitor writes or chooses goes to our own server or stays in the browser: a page may talk to nobody else. And nobody shows a page
 * inside another one, below a heading that makes it look like a public office.
 */
const POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; form-action 'none'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'";
const SAME = { 'Content-Security-Policy': POLICY, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
/** Search engines stay out unless the server is told otherwise, and out of the admin's pages always. It is a header, so the same build serves the test address and the public one. */
export const headers = (path: string, searchable: boolean): Record<string, string> => searchable && !/^\/(?:admin|api)(?:\/|$)/.test(path) ? SAME : { ...SAME, 'X-Robots-Tag': 'noindex' };
