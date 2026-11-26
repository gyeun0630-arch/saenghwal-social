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
// Instagram gets only these two card slots (since 2026-11-24); the other three go to Threads only.
export const INSTAGRAM_SLOTS: Slot[] = ['noon','evening'];
// Whether a run for this slot may post to Instagram; an explicit only=instagram (manual re-post) always may. Slot-less kinds (weekly lists, ig-health-daily) are unchanged.
export const postsToInstagram = (slot:Slot|undefined,only?:string) => !slot || INSTAGRAM_SLOTS.includes(slot) || only?.toLowerCase() === 'instagram';
// Two reels a day since 2026-11-24, both made from the same source day's posts: 20:00 from the most viewed, 12:30 from the runner-up (so a day never repeats a post).
// Kept as content/reels/<date>/<account><suffix>.mp4|json.
export const REEL_SLOTS = [
  {key:'midday',time:'12:30',suffix:'-1230',folder:'릴스_12시30분',rank:2},
  {key:'evening',time:'20:00',suffix:'',folder:'릴스_20시',rank:1},
] as const;
// health keeps its original content/<date>/… layout; other accounts live under content/<account>/<date>/….
export const contentDir = (root:string,account:Account='health') => account === 'health' ? join(root,'content') : join(root,'content',account);
export const contentPath = (root:string,date:string,slot:Slot,account:Account='health') => join(contentDir(root,account),date,slot,'post.json');

// A ready prepared post with no Threads text: made ('(만들 수 없음)') before the site had data for that slot.
export const isEmptyPlanned = (p:PlannedPost|null) => !!p && p.status !== 'skip' && !p.threads;
// Runs of 2+ back-to-back empty slots in [date, slot, post] order (only the dates passed in), e.g. the 6-day 생활청약 gap of 11/21–11/26.
export const emptyRuns = (posts:{date:string;slot:Slot;post:PlannedPost|null}[]) => {
  const runs:string[][] = []; let cur:string[] = [];
  for (const p of [...posts,null]) { if (p && isEmptyPlanned(p.post)) cur.push(`${p.date} ${p.slot}`); else { if (cur.length >= 2) runs.push(cur); cur = []; } }
  return runs;
};

export async function loadPlanned(root:string,date:string,slot:Slot,account:Account='health'):Promise<PlannedPost|null> {
  const file = contentPath(root,date,slot,account);
  return existsSync(file) ? JSON.parse(await readFile(file,'utf8')) as PlannedPost : null;
}
