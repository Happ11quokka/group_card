// What is said about 나도요 and reports, the same in the list and on the wall. Never a word that ranks lines: a number is only ever said about the
// line it belongs to.
import type { Reported } from './api';

/** Nothing about a line nobody has agreed with yet: a zero would only sound sad. */
export const agreed = (n: number) => n ? `${n.toLocaleString('ko')}명이 나도요라고 했어요.` : '';
export const WHY = '왜 신고하나요? 이유를 고르면 바로 가려져요.';
export const reported = ({ hidden }: Reported) => hidden ? '신고했어요. 운영자가 볼 때까지 이 글은 가려져요.' : '신고했어요. 운영자가 이미 확인하고 남겨 둔 글이라서 그대로 보여요.';
