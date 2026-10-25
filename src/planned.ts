import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
// Posts prepared ahead by `npm run plan` (src/plan.ts); the scheduled job uploads these when present.
export type Slot = 'morning'|'noon'|'evening';
export type PlannedPost = {date:string;slot:Slot;time:string;title:string;status:'ready'|'skip';threads:{text:string;images:string[]}|null;instagram:{text:string;images:string[]}|null};
export const SLOTS: {slot:Slot;kind:'health-daily'|'health-noon'|'health-evening';time:string;folder:string}[] = [
  {slot:'morning',kind:'health-daily',time:'08:00',folder:'1_아침_08시'},
  {slot:'noon',kind:'health-noon',time:'12:00',folder:'2_점심_12시'},
  {slot:'evening',kind:'health-evening',time:'19:00',folder:'3_저녁_19시'},
];
export const contentPath = (root:string,date:string,slot:Slot) => join(root,'content',date,slot,'post.json');

export async function loadPlanned(root:string,date:string,slot:Slot):Promise<PlannedPost|null> {
  const file = contentPath(root,date,slot);
  return existsSync(file) ? JSON.parse(await readFile(file,'utf8')) as PlannedPost : null;
}
