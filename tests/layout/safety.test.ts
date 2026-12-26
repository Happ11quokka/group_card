import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { refuse } from '../../src/gate';
import { newDraft } from '../../src/line';
import { advise, inspect, type Trouble } from '../../src/safety';

/** What was found, as `kind:the marked words`. */
const found = (text: string) => inspect(text).map(x => `${x.kind}:${text.slice(x.from, x.to)}`);
/** One text per row; what has to be marked stands in 「」, everything else has to stay unmarked. */
const marks = (kind: Trouble, rows: string) => it.each(rows.trim().split('\n').map(r => r.trim()))(`${kind}: %s`, row => {
  expect(found(row.replace(/[「」]/g, ''))).toEqual(Array.from(row.matchAll(/「(.*?)」/g), m => `${kind}:${m[1]}`));
});
const passes = (rows: string) => it.each(rows.trim().split('\n').map(r => r.trim()))('lets pass: %s', row => expect(found(row)).toEqual([]));

describe('contact data', () => {
  marks('phone', `
    답은 「010-1234-5678」로 주세요
    「01012345678」이에요
    「010 1234 5678」 번으로 연락
    「010.1234.5678」
    「(010)1234-5678」
    「010 / 1234 / 5678」
    「0 1 0 1 2 3 4 5 6 7 8」
    「01 01 23 45 67 8」
    「０１０－１２３４－５６７８」
    「⓪①⓪-①②③④-⑤⑥⑦⑧」
    「0️⃣1️⃣0️⃣1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣8️⃣」
    「공일공-일이삼사-오육칠팔」
    제 번호는「공일공일이삼사오육칠팔」이에요
    「공일공에 일이삼사에 오육칠팔」이요
    「공1공 1이3사 5육7팔」
    「010 다시 1234 다시 5678」
    「O1O-1234-5678」
    「ㅇ1ㅇ-1234-5678」
    「010ㅡ1234ㅡ5678」
    「010♡1234♡5678」
    「010一1234一5678」
    「공일공一일이삼사一오육칠팔」
    「〇一〇一二三四五六七八」
    「零一零 一二三四 五六七八」
    「〇一〇-一二三四-五六七八」
    「空壹空 一二三四 五六七八」
    「٠١٠-١٢٣٤-٥٦٧٨」
    「۰۱۰۱۲۳۴۵۶۷۸」
    「०१०-१२३४-५६७८」
    「๐๑๐ ๑๒๓๔ ๕๖๗๘」
    「𝟎𝟏𝟎-𝟏𝟐𝟑𝟒-𝟓𝟔𝟕𝟖」
    「о1о-1234-5678」
    「ο1ο-1234-5678」
    「010-١٢٣٤-5678」
    「٠١٠1234٥٦٧٨」
    「010-12٣٤-5678」
    「010ㅋ1234ㅋ5678」
    「010-1234-5678」 2시 이후
    2월 7일 「010-1234-5678」
    「+82 10-1234-5678」
    「10-1234-5678」
    「011-234-5678」
    「02-123-4567」
    「031) 214 - 3015」
    「0212345678」
    「070-1234-5678」
    「0507-1234-5678」
    「1588-1234」번으로 걸었어요
    전화 「1234-5678」`);
  marks('resident', `
    왜 「900101-1234567」 또 적나요
    「9001011234567」
    「900101 1234567」
    「900101 - 1 2 3 4 5 6 7」
    「９００１０１－１２３４５６７」
    「90.01.01-1234567」
    「구공공일공일 일이삼사오육칠」
    「900101다시1234567」
    「010101-3234567」
    「٩٠٠١٠١-١٢٣٤٥٦٧」
    「九〇〇一〇一-一二三四五六七」
    「900101-١٢٣٤٥٦٧」
    「900101-123٤567」
    「٩٠٠١٠١1234567」
    「900101-1******」
    「19900101-1234567」
    주민번호 「900101」`);
  marks('mail', `
    답장은 「abc@naver.com」으로
    문의는「abc@naver.com」
    「abc @ naver . com」
    제 메일 「a b c @ n a v e r . c o m」 이에요
    「ａｂｃ＠ｎａｖｅｒ．ｃｏｍ」
    「abc골뱅이naver.com」
    「abc 골뱅이 네이버 닷컴」
    「abc(at)gmail(dot)com」
    「abc@네이버」
    「abс@nаver.cоm」
    「αbc@ναver.com」
    「홍길동@naver.com」`);
  it.each(['010-1234-5678٩( ᐛ )و', '전화 주세요 01012345678٩(๑>◡<๑)۶', '(۶•̀ᴗ•́)۶010-1234-5678', '900101-1234567٩( ᐛ )و', '(๑•̀ㅂ•́)۶01012345678٩', '010-1234-5678١'])('is not led astray by the face beside a number: %s', text => {
    const kind = text.includes('900101') ? 'resident' : 'phone', all = inspect(text); expect(all.map(x => x.kind)).toEqual([kind]); expect(text.slice(all[0].from, all[0].to)).toContain(/[\d-]{11,}/.exec(text)![0]);
  });
  it('sees through characters that cannot be seen', () => {
    expect(found('0\u200b1\u200b0-1234\u2060-5678')[0]).toMatch(/^phone/); expect(found('씨\u200b발')).toEqual(['abuse:씨\u200b발']);
  });
});

describe('swear words', () => {
  marks('abuse', `
    창구가 「씨1발」 너무 멀어요
    아 「시 발」 진짜
    「씨이이발」
    「시*발」
    「ㅅㅣㅂㅏㄹ」
    「ㅅ ㅣ ㅂ ㅏ ㄹ」
    「시ㅂㅏㄹ」
    「ㅆㅣ발」
    「ㅅ1ㅂ」 뭐야
    「ㅂㅅ」
    「ㅄ」
    「병1신」 같은 양식
    「ㅂㅕㅇㅅㅣㄴ」
    「존나」 느려요
    「존 나」 느려요
    「ㅈㄴ」 느려요
    「지랄」
    「개새끼」
    「개 새 끼」
    「이 새끼」들
    「ㄱㅐㅅㅐㄲㅣ」
    「개같은」 행정
    「미친놈」
    「또라이」
    「ｆｕｃｋ」
    「f*ck」
    「tlqkf」
    「씨bal」
    「🖕🏽」`);
});

describe('ordinary complaints', () => {
  it('lets every sample line pass, also without its blanks', () => {
    const texts = readFileSync(new URL('../../src/data/samples.txt', import.meta.url), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('|')[2]);
    expect(texts.length).toBeGreaterThanOrEqual(200);
    expect(texts.filter(t => inspect(t).length || inspect(t.replace(/ /g, '')).length)).toEqual([]);
  });
  passes(`
    번호표 47번
    2월 7일
    2027.02.07 10:30~12:00
    26.02.07 1:30~12:00
    02/07 10:30, 03/08 11:30
    9시부터 18시까지, 12시~13시는 점심
    오후 5시 10분에 닫아요
    10시 8분에 열어요
    등본 400원, 초본 400원, 인감 600원
    260207 1,234,567원
    1800-2000원
    101동 1204호, 3층 301호 2번 창구
    260207 101-1204
    별지 제12호의2서식
    제2026-1234호
    접수번호 2612-0012345
    사업자번호 123-45-67890
    우편번호 03154
    바코드 8801234567890
    110번에 전화했더니 120번으로 가래요
    1588로 시작하는 번호
    010으로 시작하는 번호만 된대요
    전화를 1000번 2000번 해도
    전화 상담 0900-1800
    비밀번호 1234 5678
    1 2 3 4 5 6 7 8 9 10
    일이 삼사일 밀려 오륙일이 걸려요
    이사 일정이 두 번 바뀌어 이 일 저 일
    @3번 글에 이어서
    메일 주소에 @ 넣으래요
    골뱅이무침 골목
    一 층 민원실, 二 층 여권 창구
    ㄱ一ㄴ 사이
    空 상자 三 개
    번호표 47번٩(๑>◡<๑)۶
    등본 400٩( ᐛ )و
    2027٩(๑•̀o•́๑)و
    260207 101-1204٩( ᐛ )و
    5시 10분까지 (۶•̀ᴗ•́)۶10시에
    2027年 1月 一日`);
  passes(`
    등본 다시 발급해 주세요
    다시발급
    이용 시 불편해요
    이용시불편
    접수시방문
    한 시간 후에야 발급
    우리 시 발 빠른 대응
    시 발 벗고 나서 주세요
    도시발전
    시발역 시간표
    버스 시발 정류장
    글씨발급
    감염병신고
    감염병신분증
    전염병신고센터
    병 신고
    간염병원
    제3조까지
    3개년 계획
    보존나무
    곱씹어 읽었어요
    얼마나 가까운지 몰라요
    밤마다 개 소리가 나요
    개소리 때문에 잠을 못 자요
    개 같은 반려동물도 등록
    무지개같은 새해
    업무를 개시키로
    새끼손가락
    이 새끼 고양이
    길고양이 새끼들
    영향을 미친 년도
    이 년 전 서류
    이팔청춘 18번 창구
    십팔번 노래
    화면이 꺼져 버려요
    재난이 닥쳐도
    서랍을 뒤져 봤어요
    엿 먹어 봤어요
    해 보지 못한 신청
    노란색스티커
    환불알림
    국가카드
    자음 ㅂ, ㅅ, ㅇ
    ㅋㅋㅋ ㅠㅠ ㅇㅇ ㄱㅅ`);
});

describe('what the visitor is told', () => {
  const draft = { ...newDraft(), mind: '불편' as const, text: '존나 느려요 010-1234-5678로 답 주세요' };
  it('names every place, the reason and the remedy, and marks them all', () => {
    const no = refuse(draft)!;
    expect(no.marks!.map(m => draft.text.slice(m.from, m.to))).toEqual(['존나', '010-1234-5678']);
    expect(no.message).toContain('‘존나’ 부분이 욕으로 읽힐 수 있어요. 다른 말로 바꿔 주세요.');
    expect(no.message).toContain('‘010-1234-5678’ 부분이 전화번호처럼 보여요. 개인정보가 남지 않게 지워 주세요.');
  });
  it('is silent once it is mended', () => expect(refuse({ ...draft, text: '너무 느려요 답 주세요' })).toBeUndefined());
  it('puts equal reasons together', () => expect(advise('시발 시발', inspect('시발 시발'))).toBe('‘시발’, ‘시발’ 부분이 욕으로 읽힐 수 있어요. 다른 말로 바꿔 주세요.'));
  it('is quick, whatever is typed', () => {
    const t = performance.now(); for (const s of ['ㅅ.', '시ㅣ', '0 ', 'a.', '가나']) inspect(s.repeat(120)); expect(performance.now() - t).toBeLessThan(1500);
  });
  it('is just as quick with a paper full of words that have to be looked up', () => {
    const words = ['바이브레이터', '다시발급이용시불편글씨파일바랄지꺼져뒤져닥쳐새끼세끼개같', '매국노달창가카박정희반인반신길라임간철수', '\ufdfa']; words.forEach(w => inspect(w));
    const t = performance.now(); for (const w of words) inspect(w.repeat(120).slice(0, 120)); expect(performance.now() - t).toBeLessThan(200);          // it was more than a second
  });
});
