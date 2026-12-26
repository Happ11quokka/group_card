// The plan of the village: where things stand, where one can walk, how high the ground is, and what is reserved for what comes later.
// Only numbers, so that the way through it can be tested without 3D (tests/layout/village.test.ts).
// One unit is about a step of the sheep, which is 1.7 high. x goes to the right, y up, z towards the visitor; the gate stands in the middle (0, 0).
import type { Point, Rect } from './walk';

export type PlaceId = 'gate' | 'yard' | 'study';
export interface Place {
  id: PlaceId;
  /** on its button */
  name: string;
  /** "to the yard", as in "… 가고 있어요" */
  towards: string;
  /** what a screen reader hears on arrival, and everybody who cannot see the picture */
  told: string;
  /** where the sheep goes when its button is pressed */
  spot: Point;
}
export const PLACES: Place[] = [
  { id: 'gate', name: '대문', towards: '대문으로', told: '대문 앞에 왔어요. 문이 활짝 열려 있고, 안으로 마당이 보여요.', spot: [0, 5.6] },
  { id: 'yard', name: '마당', towards: '마당으로', told: '마당에 왔어요. 왼쪽에 소나무와 장독대가 있고, 오른쪽에 사랑방이 있어요.', spot: [0, -8.6] },
  { id: 'study', name: '사랑방', towards: '사랑방으로', told: '사랑방에 왔어요. 창으로 아침 햇살이 들고, 책상 위에 빈 책이 펼쳐져 있어요.', spot: [7.4, -10.2] },
];

/** The house: the middle of its pillars, and half of what they take. Its middle bay, 4.6 wide, is the study. */
export const HOUSE = { x: 8.6, z: -11.6, floor: 0.85, half: [4.2, 2] as Point, study: 2.3 };
export const WALLS = { left: -10.5, right: 15.5, back: -17.5 };

/** Which place a spot belongs to. */
export const placeAt = ([x, z]: Point): PlaceId => z > -1.2 ? 'gate' : Math.abs(x - HOUSE.x) < HOUSE.study && z < HOUSE.z + 2.3 ? 'study' : 'yard';

/** Where the middle of the sheep may be: inside one of these … */
export const FREE: Rect[] = [
  [-8, 2.2, 8, 8.4],                                          // the lane before the gate
  [-0.75, -6.8, 0.75, 2.4],                                   // through the gate, between the beds along the wall
  [-8, -13.6, 3.4, -6.4],                                     // the yard
  [3.2, -7.7, 13.6, -6.4],                                      // before the house
  [7.5, -9.9, 9.7, -7.5],                                    // up the steps
  [6.8, -11.2, 10.4, -9.6],                                   // the study, as far as the desk
];
/** … and in none of these. */
export const TAKEN: Rect[] = [
  [-3.7, -14, 3.7, -11.1],                                    // the mat, see STANDS.screen
  [-9, -14, -5.2, -11],                                       // the jars
  [9.75, -11.4, 10.6, -10.4],                                 // the bookcase
];

/** How high the ground is. */
export function height([x, z]: Point): number {
  const dx = Math.abs(x - HOUSE.x), front = HOUSE.z + HOUSE.half[1];
  if (dx < HOUSE.study && z < front + 0.15) return HOUSE.floor;
  if (dx < 1.15 && z < front + 0.75) return 0.62;                // the stone where shoes are left
  if (dx < HOUSE.half[0] + 0.9 && z < front + 1.35) return 0.4;
  if (dx < 1.3 && z < front + 1.85) return 0.2;
  return Math.abs(x) < 2.6 && Math.abs(z) < 1.75 ? 0.14 : 0;
}

/** Room kept free for what is still to come. Nothing else stands there, and the sheep walks around it. */
export const STANDS = {
  /** #29: the folding screen on its mat, facing the visitor. The middle of its foot, and how much room it has. */
  screen: { x: 0, y: 0.05, z: -12.4, width: 6.4, height: 3, depth: 1.7 },
  /** #29: screens that are full, before the wall on both sides of the gate, where everybody comes past */
  finished: [{ x: 5.4, y: 0, z: 1.3, width: 3, height: 1.7 }, { x: -5.4, y: 0, z: 1.3, width: 3, height: 1.7 }],
  /** #29: hooks for lanterns, the nearest to the way first: along the eaves of the house and of the wall behind the yard. A lantern hangs down from here and is up to 0.8 high. */
  lanterns: [
    ...[-3.6, -2.7, 2.7, 3.6, -1.7, 1.7, -0.6, 0.6].map(x => [HOUSE.x + x, 3.22, HOUSE.z + 3.05]),
    ...Array.from({ length: 22 }, (_, i) => [(i % 2 ? 1 : -1) * (0.5 + Math.floor(i / 2)) * 0.95, 2.3, WALLS.back + 0.62]).filter(([x]) => x > WALLS.left + 0.8),
  ] as [number, number, number][],
  /** #30: the empty wall of the study above the desk, for examples of what has changed. Its middle and size; it faces the visitor. */
  examples: { x: HOUSE.x, y: 2.32, z: HOUSE.z - 1.9, width: 4, height: 1.05 },
};
