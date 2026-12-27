import where from './motion.json';
import kiteGrid from './panel-kite-grid.png';
import maehwaGrid from './panel-maehwa-grid.png';
import pouchGrid from './panel-pouch-grid.png';
import sheepGrid from './panel-sheep-grid.png';
import sunriseGrid from './panel-sunrise-grid.png';
import tigerGrid from './panel-tiger-grid.png';

export interface PanelInfo {
  key: string;
  /** what the finished picture shows, for screen readers and the no-3D page */
  title: string; alt: string;
  /** What it stands for here, a word and a sentence. Read from left to right the six tell how a complaint becomes a change. The customs behind them are
   *  old (the sun and the peaks stood behind the king's seat, kites carried bad luck away, a moon jar is joined from two bowls); this reading is the work's own. */
  means: { word: string; says: string };
  /** full painting, sampled by the paper from far away */
  painting: string;
  /** 144 x 256 version, the exact input of the layout */
  grid: string;
  seed: number;
  /** where one stands when coming to read, in panel units */
  start: { x: number; y: number };
  /** the painting come to life, a part of FILM */
  motion: Clip;
}

export interface Clip {
  /** the part of the video that belongs to this panel: x, y of the lower left corner, width, height, all 0..1 */
  crop: [number, number, number, number];
  /** when this panel moves in it, in seconds. Before and after that it shows the painting. */
  from: number; to: number;
  /** what happens in it, for screen readers */
  alt: string;
}

/** One video with all six panels side by side, made by assets-src/pack-motion.py. They move one after the other. */
export const FILM = `${import.meta.env.BASE_URL}motion/screen.mp4`;

const panel = (key: keyof typeof where, title: string, alt: string, grid: string, seed: number, start: { x: number; y: number }, word: string, says: string, moves: string): PanelInfo =>
  ({ key, title, alt, means: { word, says }, painting: `${import.meta.env.BASE_URL}art/panel-${key}.webp`, grid, seed, start, motion: { ...where[key] as Omit<Clip, 'alt'>, alt: moves } });

/** The six panels of the folding screen, from left to right. */
export const PANELS: PanelInfo[] = [
  panel('sunrise', '새해 해돋이', '다섯 봉우리 뒤로 금빛 해가 떠오르고, 왼쪽에는 하얀 달, 양옆에는 붉은 소나무가 서 있는 그림', sunriseGrid, 2116, { x: 5.4, y: 10.6 },
    '시작', '임금님 자리 뒤에 있던 해와 산을 우리의 한 줄로 다시 그려요.',
    '종이 해가 산 뒤로 숨었다가, 달과 자리를 바꾸며 다시 떠올라요.'),
  panel('tiger', '까치와 호랑이', '소나무 가지에 앉은 까치와, 그 아래에서 혀를 내밀고 웃는 커다란 호랑이 그림', tigerGrid, 2027, { x: 5.7, y: 10.5 },
    '말하기', '작은 까치가 큰 호랑이에게 스스럼없이 말을 걸어요.',
    '종이 호랑이가 눈을 깜빡이고 까치를 힐끔 올려다봐요.'),
  panel('sheep', '붉은 양', '색동 목도리를 두르고 혀를 쏙 내민 커다란 붉은 양 그림', sheepGrid, 2103, { x: 4.6, y: 9.2 },
    '함께하기', '2027년은 붉은 양의 해예요. 무리 지어 사는 양처럼 서로 공감해요.',
    '종이 양이 꾸벅 졸다가 번쩍 깨어 고개를 들고, 안 잔 척 눈을 굴려요.'),
  panel('pouch', '복주머니', '조각보 띠를 두른 붉은 복주머니와, 그 위로 박씨를 물고 나는 제비 그림', pouchGrid, 2107, { x: 4.6, y: 9 },
    '모으기', '새해에 복을 주고받듯 한 줄씩 모아 담아요.',
    '제비가 떨어뜨린 박씨를 복주머니가 꿀꺽 삼켰다가 도로 뱉고, 양쪽 술이 흔들려요.'),
  panel('kite', '방패연', '색동 치마를 단 커다란 방패연과, 얼레를 잡은 두 손, 곁에서 나는 까치 그림', kiteGrid, 2105, { x: 4.6, y: 9.6 },
    '떠나보내기', '연에 나쁜 운을 실어 날리듯 묵은 불편을 날려 보내요.',
    '종이 연이 바람에 기우뚱하며 줄을 당기고, 얼레 잡은 두 손이 딸려 올라가요.'),
  panel('maehwa', '매화와 달항아리', '둥근 달항아리에 꽂힌 매화 가지에 붉은 꽃, 분홍 꽃, 흰 꽃이 핀 그림', maehwaGrid, 2135, { x: 4.6, y: 9.4 },
    '이어지기', '위아래를 이어 빚은 달항아리처럼 국민과 행정을 이어요.',
    '매화 꽃잎이 흔들흔들 내려와 달항아리에 앉았다가 미끄러져요.'),
];

/** Instead of a picture that did not come at all. */
export const absent = (...panels: PanelInfo[]) => `${panels.map(p => p.title).join(', ')} 그림은 불러오지 못했어요. 페이지를 다시 열면 보일 수 있어요.`;

/** The panel a visit starts at. */
export const FIRST = PANELS.findIndex(p => p.key === 'tiger');
