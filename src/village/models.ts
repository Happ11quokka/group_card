// One place that says for each thing in the village: this model if there is one, otherwise what is built or cut out here.
//
// To put a model in: lay the file into public/village/, name it in `glb`, and look at the place. `high` is how high the thing is in the village,
// `foot` where its middle on the ground lies as shares of its width and depth (the middle if left out), `turn` how far it has to be turned to
// face the visitor. Nothing else has to change: where things stand and where one can walk is in plan.ts, and it was drawn for these sizes.
// The code that reads models is fetched only when one is named here. If a model cannot be had, its stand-in stands there.
import { Group, type Object3D } from 'three';
import { gate } from './gate';
import { house } from './house';
import type { Sheets } from './paper';
import { doll, solid, type Figure } from './sheep';
import { cutout, jars } from './yard';

export interface Entry { glb?: string; high: number; foot?: [x: number, z: number]; turn?: number; standIn(sheets: Sheets, light: boolean): Object3D }
const entries = <K extends string>(e: Record<K, Entry>) => e;

export const MODELS = entries({
  /** 3.6 wide between the posts, a way of 3 through the middle */
  gate: { high: 5.4, standIn: gate },
  /** 8.4 by 4 between the outer pillars, floor at 0.85, and an open middle bay of 4.6: the study is built into it (house.ts) */
  house: { high: 6, standIn: house },
  pine: { high: 6.4, standIn: s => cutout(s, 'pine', 6.4) },
  jars: { high: 1.75, standIn: s => jars(s) },
});
/** The sheep is moved, so its stand-in is more than a thing: it shows another side with every turn. */
export const SHEEP: { glb?: string; high: number; foot?: [number, number]; turn?: number } = { high: 1.75 };

export async function bring(name: keyof typeof MODELS, sheets: Sheets, light: boolean): Promise<Object3D> {
  const entry: Entry = MODELS[name]; return (entry.glb && await model({ ...entry, glb: entry.glb })) || entry.standIn(sheets, light);
}
export async function bringSheep(sheets: Sheets): Promise<Figure> {
  const body = SHEEP.glb && await model({ ...SHEEP, glb: SHEEP.glb }); return body ? solid(body) : doll(sheets, SHEEP.high);
}

async function model(entry: { glb: string; high: number; foot?: [number, number]; turn?: number }): Promise<Group | undefined> {
  try { return await (await import('./glb')).load(`${import.meta.env.BASE_URL}village/${entry.glb}`, entry); } catch (e) { console.warn(`no model ${entry.glb}`, e); return undefined; }
}
