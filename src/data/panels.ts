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
  /** full painting, sampled by the paper from far away */
  painting: string;
  /** 144 x 256 version, the exact input of the layout */
  grid: string;
  seed: number;
  /** where one stands when coming to read, in panel units */
  start: { x: number; y: number };
  /** the painting come to life; first and last frame are the painting */
  motion?: Clip;
}

export interface Clip {
  src: string;
  /** the part of the video that belongs to this panel, if one video shows several: x, y of the lower left corner, width, height, all 0..1 */
  crop?: [number, number, number, number];
  /** what happens in it, for screen readers */
  alt: string;
}

const panel = (key: string, title: string, alt: string, grid: string, seed: number, start: { x: number; y: number }, moves?: string): PanelInfo =>
  ({ key, title, alt, painting: `${import.meta.env.BASE_URL}art/panel-${key}.webp`, grid, seed, start, motion: moves ? { src: `${import.meta.env.BASE_URL}motion/${key}.mp4`, alt: moves } : undefined });

/** The six panels of the folding screen, from left to right. */
export const PANELS: PanelInfo[] = [
  panel('sunrise', '새해 해돋이', '다섯 봉우리 뒤로 금빛 해가 떠오르고, 왼쪽에는 하얀 달, 양옆에는 붉은 소나무가 서 있는 그림', sunriseGrid, 2116, { x: 5.4, y: 10.6 }),
  panel('tiger', '까치와 호랑이', '소나무 가지에 앉은 까치와, 그 아래에서 혀를 내밀고 웃는 커다란 호랑이 그림', tigerGrid, 2027, { x: 5.7, y: 10.5 },
    '종이 호랑이가 눈을 깜빡이고 까치를 힐끔 올려다봐요.'),
  panel('sheep', '붉은 양', '색동 목도리를 두르고 혀를 쏙 내민 커다란 붉은 양 그림', sheepGrid, 2103, { x: 4.6, y: 9.2 }),
  panel('pouch', '복주머니', '조각보 띠를 두른 붉은 복주머니와, 그 위로 박씨를 물고 나는 제비 그림', pouchGrid, 2107, { x: 4.6, y: 9 }),
  panel('kite', '방패연', '색동 치마를 단 커다란 방패연과, 얼레를 잡은 두 손, 곁에서 나는 까치 그림', kiteGrid, 2105, { x: 4.6, y: 9.6 }),
  panel('maehwa', '매화와 달항아리', '둥근 달항아리에 꽂힌 매화 가지에 붉은 꽃, 분홍 꽃, 흰 꽃이 핀 그림', maehwaGrid, 2135, { x: 4.6, y: 9.4 }),
];

/** The panel a visit starts at. */
export const FIRST = PANELS.findIndex(p => p.key === 'tiger');
