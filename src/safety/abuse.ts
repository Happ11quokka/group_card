// Swear words. Two nets: our own rules for the words that matter most, which also catch the usual ways
// around a filter and know the ordinary words that contain the same syllables, and the word list of
// `korcen` (Apache-2.0) for hundreds of rarer spellings. korcen by itself refuses "다시 발급", "이용 시 불편"
// and "5시 10분", because it drops blanks and reads digits as letters. So it is asked word by word, sees
// only whole syllables, and is not believed on syllables that are common in everyday Korean.
import { check } from 'korcen/dist/checkBadLang';
import { join, type Folded } from './fold';
import type { Span } from './contact';

/** Between two syllables of a disguised word: 시1발, 씨*발, 시..발. A blank is handled separately. */
const GAP = "[^가-힣ㄱ-ㅣa-z\\s,()]{0,4}[a-zㅣㅡ]?[^가-힣ㄱ-ㅣa-z\\s,()]{0,4}";
/** `~` = a gap may stand here. (?<!H) and (?!H): beginning and end of a Hangul word. */
const rule = (source: string) => new RegExp(source.replace(/~/g, GAP).replace(/H/g, '[가-힣]'), 'g');

const WORDS = [
  // 시발 and relatives; not 다시 발급, 동시발생, 시발점, 도시발전, 전염병 신고 ...
  '(?<![글날솜맵저불말음])[씨씹쓰씌쒸쓔ㅆ]~[이ㅣ]{0,4}~[발팔빨벌뻘봘뱔](?![표언생령행]|벌이)',
  '(?<![다즉임표택혹동일역도수상당잠응제지게실접입출몇매필])[시ㅅ]~[이ㅣ]{0,4}~발(?![급생송행표견전언점역차택자음령주부달끝목길판포탄사권매굴간현화열코품레명광버신암령육소]|\\s*(?:정류|시각|시간|시점|버스|열차|종착|종점|노선))',
  '(?<!H)시~바[아ㅏ]?알', '(?<!H)[시씨]~바(?:[ㄹ라]|새끼|것)?(?!H|\\s*(?:견|이누|강아지|개))', '씨~방새', '[시씨]~부~[랄럴]', '쓰바(?!H)', '(?<!H)씹(?!H)', '(?<!H)[시씨]\\s+이\\s+발(?!H)', '(?<![가-힣\\d])[시씨]\\s*[\\d.*^~-]\\s*발(?!H)', '[시씨]~[벨밸]~[롬럼놈]', '[시씨]b[au]l', '(?<![a-z])s+h?[iy]+[발팔벌]', '(?<![a-z\\d])c발(?!H)', '(?<![다H])시~[벌팔](?![금찌어점칙써아고려로린던았])', '(?<![가-힣\\d])[시씨]8(?![\\d분명개시월호층번]| )',
  '(?<!H)십~?팔~?(?:놈|년아|새끼|롬)', '18~(?:놈|롬|새끼)', 'ㅅ[^가-힣ㄱ-ㅣ\\s,]{0,3}ㅂ', 'ㅆ[^가-힣ㄱ-ㅣ\\s,]{0,3}ㅂ', '[시씨]~ㅂ',
  // spelled out with blanks; "우리 시 발 빠른 대응" is no swearing
  '(?<!H)[시씨]\\s+발(?!H)(?!\\s*(?:빠|벗|디|맞|묶|닿|동동))', '(?<!H)[시씨]\\s+발\\s*(?:놈|년|새끼|롬)', '(?<!H)병\\s+신(?!H)', '(?<!H)존\\s+나(?!H)', '(?<!H)지\\s+랄(?!H)', '(?<!H)개\\s+새\\s+끼',
  '병~[ㅇ우]?~신(?![고청약속규종장체상병형발분설생문]|년(?:생|에|부터|도|\\s*(?:새해|정월|\\(?\\d)))', '(?<!H)[븅빙]~신(?!H)', '븅신', '붕신(?!H)', 'ㅂ[^가-힣ㄱ-ㅣ\\s,]{0,3}ㅅ(?!ㅇ)', 'ㅄ', '병~ㅅ', 'ㅂ신(?![고청약속규])',
  '(?<![의보생공상현기실잔])[존죤]~나(?![무라])', '존~내(?!H)', 'ㅈ[^가-힣ㄱ-ㅣ\\s,]{0,3}ㄴ(?![ㄱ-ㅎ])', '좆', 'ㅈ\\s?~(?:같|까(?!지)|망|됐|된|돼)', '(?<!H)조~까(?![지])', '[좃좇](?:같|까|밥|나|도)',
  '지~랄', 'ㅈ[^가-힣ㄱ-ㅣ\\s,]{0,3}ㄹ(?![ㄱ-ㅎ])', '(?<!곱)씹~(?:새(?:~끼)?|창|년|할|놈|덕|쌔|탱|선비)',
  // 새끼 also means the young of an animal
  '(?<!H)개\\s?~[새쉐섀색쌔]~[끼기키이히](?![손줄고로는])', '(?<!H)개~ㅅㄲ', '(?<!H)개~시~[키끼](?![가-힣]|\\s*로)', '[ㅅㅆ]~(?:ㄲ|끼)', '[씨시]~발\\s?[새쉐]~끼', '(?<!H)(?:이|저|그|요|네|니|미친|또라이|호로|후레|쌍|잡|쓰레기|거지|나쁜|못된|망할|염병할)\\s?[새쉐]~끼(?![손줄]|\\s*(?:고양|강아지|돼지|오리|염소|사슴|제비|곰|새|양|말|소)|를? 낳)', '새~끼(?:야|들아|[ㅑ])',
  '(?<!동물원)(?:원|장|관|(?<!사)자|런|딴|것들|사람)\\s?새~끼(?![손줄]|\\s*(?:고양|강아지|돼지|오리|염소|사슴|제비|곰|새|양|말|소|호랑|사자|토끼))',
  '(?<!H)개~같(?:은|네|이|아|다|애)(?!\\s*(?:반려|동물|애완|가축|짐승))', '(?<!H)개\\s같(?:은|네|이|아|다|애)(?!\\s*(?:반려|동물|애완|가축|짐승))', '(?<!H)개소리(?:야|하[지네고는]|네|\\s+하[지네고는]|\\s*(?:지껄|집어))',
  '미~친\\s?[놈넘롬]', '미~친년(?!도|간|대)', '미친\\s년(?![도간대월])', '[썅쌍]~[년놈넘]', '썅', '(?:망할|썩을|더러운)\\s?[년놈](?![도간대월H])', '(?<!H)[창걸]레?~년(?!도|간)', '창~녀',
  '꺼져라', '^꺼져[^가-힣]*$', '(?:당장|야|썩)\\s?꺼져(?!H|\\s*(?:버|있))', '(?:^|[.!?~]\\s*|(?:좀|야|걍|그냥)\\s)닥쳐(?!H)', '닥쳐라', '닥치라고', '(?:입|주둥이|아가리)\\s?(?:좀\\s?)?닥[쳐치]', '아가리(?:\\s?(?:닫|닥|찢|여))', '뒤져라', '[뒤디]~질래', '뒈[져진질졌]', '나가\\s?(?:뒤져|죽어)',
  '엿\\s?(?:먹어(?!\\s?[보봤]|요)|먹으라|처먹|같[은네])', '(?<!H)[염옘엠]병(?:할|하|떨|지)', '(?<!H)니~[애에]~미', '느~금~마', 'ㄴㄱㅁ', '(?<!\\S)ㅗ{2,}(?!\\S)', '^ㅗ$', '🖕',
  // the same with Latin letters, or typed with the keyboard left on English
  '(?<![a-z])(?:f[^a-z가-힣]{0,2}[u*@][^a-z가-힣]{0,2}[c*]?[^a-z가-힣]{0,2}k(?:ing|er|ed|s)?|fu+c+k+[a-z]*|sh[i1!*]t+(?:ty|s)?|b[i1!*]tch(?:es)?|a[s$]{2}hole|motherf[a-z*]+|s?sibal|s?siba|tl[qv]kf|qudtls|whssk|rotorl|rotprl|wlfkf)(?![a-z])',
].map(rule);

/** Syllables korcen takes for swearing that turn up inside ordinary words, or words that are only rude in some places. */
const ORDINARY = new RegExp(`^(?:${[
  '[다리야싸치찌십씨시쑤]발|발씨|시[방불바벌팔]|씨[방불바볼파앙양]|쉬[바불]|스벌|랄지|병[긴딱신]|벼신|비응신|염병|엠병|옘병',                // 다시발급, 이용시불편, 글씨파일, 바랄지, 감염병긴급
  '꺼져|뒤져|뒤질|디진다|닥쳐|닥치라|엿먹어|엿같|새끼|세끼|새키|새까|새뀌|셰리|쉐리|십새|이새기|조까|쫒|줫|좇|좋물|아가리해|꼽나',
  '[게계걔].*|개(?:같|소리|년|돼지|넌|넘|논|녀나|련|습|식기|시키|발남아|가든|걸레|너마|족|색|씀)',
  '보지|자지|자짓|보짓|잦이|야스|색스|색수|섹그|불알|텐가|바이브레이터|자위|남창|애널|젖[나만]|질싸|딸쳐|로리물|모유물|몸의대화|성노예|매춘부|근친상간|자궁문신|지스팟|뒤로너어줘',
  '운지|깔보|같은년|종간나|중생아|그지색|장애[년려]|도구년|매국노|창녀|[너노니]에미|니애미|니엄마|니아빠|엄마없.*|아빠없는|아버지없는게|어머니없는게|느금',
  '달창|가카|박정희|반인반신|데미갓|문빠|길라임|간철수|훠훠훠',
].join('|')})$`);

/**
 * korcen takes about 30 µs for an answer, and a line of 120 letters has thousands of pieces. So nothing is asked twice while one text is
 * read, pieces longer than its longest word are left out, and after a few hits there is enough to mend.
 */
const LONGEST = 10, ENOUGH = 5;
type Ask = (piece: string) => boolean;
export const remembering = (): Ask => { const known = new Map<string, boolean>(); return piece => { let says = known.get(piece); if (says === undefined) known.set(piece, says = check(piece)); return says; }; };

/** Shortest piece of a word that korcen objects to. */
function smallest(word: string, bad: Ask): Span | undefined {
  if (!word || !bad(word)) return undefined;
  for (let n = 1; n <= Math.min(LONGEST, word.length); n++) for (let i = 0; i + n <= word.length; i++) if (bad(word.slice(i, i + n))) return { from: i, to: i + n };
  return undefined;
}

/** True if the hit is only there because korcen leaves out words it knows as harmless and so pushes two halves together: 개(발로)시키. */
const pushed = (hit: string, bad: Ask) => hit.length > 3 && [...hit].some((_, i) => i > 0 && [...hit].some((_, k) => k > i && bad(hit.slice(0, i) + hit.slice(k))));

function listed(word: string, at: number, bad: Ask, found: Span[]) {
  const s = found.length < ENOUGH ? smallest(word, bad) : undefined; if (!s) return;
  const hit = word.slice(s.from, s.to), rest = word.slice(s.to);
  // 개 only begins a swear word at the beginning of a word (not 무지개 …), and 년 may be the beginning of 년도
  const harmless = ORDINARY.test(hit) || hit[0] === '개' && s.from > 0 || hit.endsWith('년') && /^[도간대월]/.test(rest) || pushed(hit, bad);
  listed(word.slice(0, s.from), at, bad, found); if (!harmless) found.push({ from: at + s.from, to: at + s.to }); listed(rest, at + s.to, bad, found);
}

/** `bad`: the same for all readings of one text */
export function abuses(f: Folded, bad = remembering()): Span[] {
  const read = (g: Folded) => {
    const rare: Span[] = []; for (const m of g.text.matchAll(/[가-힣]{2,}/g)) listed(m[0], m.index, bad, rare);
    return [...WORDS.flatMap(w => Array.from(g.text.matchAll(w), m => ({ from: m.index, to: m.index + m[0].length }))), ...rare].map(s => ({ from: g.from[s.from], to: g.to[s.to - 1] }));
  };
  const joined = join(f);
  return joined.text === f.text ? read(f) : [...read(f), ...read(joined)];
}
