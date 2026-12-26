// What people have made together, in the village: the folding screen that is being filled, the full ones beside the gate, and a lantern for
// every 나도요. The numbers are those of the server and are never rounded up; until they are here, the yard is as on the first day.
import { Group } from 'three';
import type { State } from '../shared/api';
import { foldingScreen, SCREEN, slip } from './folding';
import { Lanterns } from './lanterns';
import { openStands } from './paper';
import { STANDS } from './plan';
import type { Village } from './village';

export interface Presses { /** the screen that is being filled */ yard(): void; full(screen: number): void }

export async function stands(village: Village, press: Presses) {
  const { sheets } = village, { screen: pictures, lantern } = await openStands(), { screen, finished } = STANDS, yard = foldingScreen(sheets, pictures), lanterns = new Lanterns(sheets, lantern); let full: number[] = [];        // the newest first
  yard.position.set(screen.x, screen.y, screen.z); lanterns.show(0, true); village.add(yard, { place: 'yard', press: press.yard }); village.add(lanterns.object, { moves: lanterns.moves });
  const beside = finished.map((_, i) => { const stand = new Group(); village.add(stand, { place: 'gate', press: () => press.full(full[i]) }); return stand; });
  return {
    /** what the server says; `atOnce`: for the first time, so nothing has just happened */
    show({ metoo, full: now }: State, atOnce: boolean) {
      lanterns.show(metoo, atOnce); const all = [...now].reverse(); if (String(all) !== String(full)) { full = all; beside.forEach((stand, i) => { stand.clear(); if (full[i]) stand.add(...one(full[i], finished[i])); }); } village.refresh();
    },
  };
  /** a full one with its number before it, turned a little to the way */
  function one(number: number, { x, y, z, width }: typeof finished[number]) {
    const small = foldingScreen(sheets, pictures), name = slip(`${number}번째 병풍`); small.scale.setScalar(width / SCREEN.width); small.position.set(x, y, z); small.rotation.y = -Math.sign(x) * 0.12; name.position.set(x, 0, z + 0.42); return [small, name];
  }
}
