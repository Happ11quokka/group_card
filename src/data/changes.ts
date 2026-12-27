// What people's opinions have changed elsewhere. Only what its own source says; every source was opened and read on CHECKED.
// None of it came about through this page, and the page says so (src/changes/list.ts).

/** when the sources were read, as they stood then */
export const CHECKED = '2026-12-27';

export interface Change {
  /** on the wall of the study, in lines of a few letters */
  wall: [string, string, string];
  title: string;
  /** what is different now */
  now: string;
  /** whose opinion it was, and which way it went */
  how: string;
  source: { by: string; name: string; date: string; url: string };
}
const release = (nttId: number) => `https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=${nttId}`, BY = '행정안전부 보도자료';

export const CHANGES: Change[] = [
  {
    // in the file joined to the release, page 1 and 2; its first prize
    wall: ['국민연금', '온라인', '신청'], title: '조기노령연금을 온라인으로 멈추고 다시 받기',
    now: '조기노령연금을 멈추거나 다시 받을 때도 모바일 앱 같은 온라인으로 신청할 수 있게 됐어요.',
    how: '한 국민이 국민연금공단에 낸 제안대로 고쳤어요.',
    source: { by: BY, name: '답답해서 내가 바꿨다! 국민 삶을 바꾼 최고의 정책 제안은?', date: '2025-12-09', url: release(122294) },
  },
  {
    // the release names it among the proposals of its open calls that were taken up; what was changed stands in the box on page 1 of the joined file
    wall: ['지방세', '증명서', '한꺼번에'], title: '지방세 증명서를 한꺼번에',
    now: '여러 지역에 세금 내는 재산이 있으면 시·군·구마다 과세증명서를 따로 떼야 했어요. 이제 세목별 과세증명서를 한꺼번에 뗄 수 있어요.',
    how: '행정안전부가 민원제도 개선 공모로 받은 제안 가운데 대표 사례로 꼽았어요.',
    source: { by: BY, name: '당신의 불편함이 정책이 됩니다 생활 속 민원 불편, 직접 바꿔보세요', date: '2026-04-27', url: release(125531) },
  },
  {
    // not "people were against it": more of them were for two rows after the discussion than before. What they agreed on is that rows alone are not the point
    wall: ['두 줄 서기', '캠페인', '멈춤'], title: '에스컬레이터 두 줄 서기 캠페인을 멈췄어요',
    now: '똑같이 두 줄로 서라는 캠페인과 규제를 더 하지 않기로 했어요. 그 대신 손잡이 잡기, 걷거나 뛰지 않기, 안전선 지키기를 알리기로 했어요.',
    how: '국민 200여 명이 모인 ‘모두의 토론회’에서 나온 의견을 바탕으로 정했어요.',
    source: { by: BY, name: '행정안전부, 국민과 함께 ‘에스컬레이터 안전 이용 문화’ 정착 나선다', date: '2026-09-23', url: release(129729) },
  },
];
