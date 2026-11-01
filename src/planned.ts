import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
// Posts prepared ahead by `npm run plan` (src/plan.ts); the scheduled job uploads these when present.
export type Slot = 'morning'|'forenoon'|'noon'|'afternoon'|'evening'|'night';
export type Account = 'health'|'cheongyak'|'jiwon';
export type PlannedPost = {date:string;slot:Slot;time:string;title:string;status:'ready'|'skip';threads:{text:string;images:string[]}|null;instagram:{text:string;images:string[]}|null};
export const SLOTS: {slot:Slot;time:string;folder:string}[] = [
  // Five a day since 2026-11-02 (the 10:00 forenoon slot was dropped; sites still serve it).
  {slot:'morning',time:'08:00',folder:'1_아침_08시'},
  {slot:'noon',time:'12:00',folder:'2_점심_12시'},
  {slot:'afternoon',time:'15:00',folder:'3_오후_15시'},
  {slot:'evening',time:'19:00',folder:'4_저녁_19시'},
  {slot:'night',time:'21:30',folder:'5_밤_21시30분'},
];
// health keeps its original content/<date>/… layout; other accounts live under content/<account>/<date>/….
export const contentDir = (root:string,account:Account='health') => account === 'health' ? join(root,'content') : join(root,'content',account);
export const contentPath = (root:string,date:string,slot:Slot,account:Account='health') => join(contentDir(root,account),date,slot,'post.json');

export async function loadPlanned(root:string,date:string,slot:Slot,account:Account='health'):Promise<PlannedPost|null> {
  const file = contentPath(root,date,slot,account);
  return existsSync(file) ? JSON.parse(await readFile(file,'utf8')) as PlannedPost : null;
}
