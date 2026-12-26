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
  /** where on the panel a visit starts, in panel units */
  start: { x: number; y: number };
}

export const TIGER: PanelInfo = {
  key: 'tiger',
  title: '까치와 호랑이',
  alt: '소나무 가지에 앉은 까치와, 그 아래에서 혀를 내밀고 웃는 커다란 호랑이 그림',
  painting: `${import.meta.env.BASE_URL}art/panel-tiger.webp`,
  grid: tigerGrid,
  seed: 2027,
  start: { x: 5.7, y: 10.5 },
};
