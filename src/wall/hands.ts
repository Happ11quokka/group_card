// The handwriting on the wall and on own papers: what the letters are set in.
export interface Hand { font: string; leading: number }
/** The people who write on the wall. */
export const HANDS: Hand[] = [
  { font: '700 #px Gaegu, "Gowun Batang"', leading: 0.98 },
  { font: '400 #px "Nanum Pen Script", "Gowun Batang"', leading: 0.86 },
  { font: '700 #px "Gowun Batang"', leading: 1.28 },
];
