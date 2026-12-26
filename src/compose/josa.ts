/** Puts the right particle behind a Korean word: 호랑이를, 번호표를, 불꽃을. */
export function josa(word: string, closed: string, open: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code <= 11171 && code % 28 ? closed : open);
}
