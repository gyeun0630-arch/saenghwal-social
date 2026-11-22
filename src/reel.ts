// Daily quiz reels per account (12:30 and 20:00 KST; --rank=2 makes the 12:30 one): yesterday's posts are compared by Threads + Instagram views, and the most
// viewed one that can become a quiz is rendered (reels/) and published as a Reel. --account=health|cheongyak|jiwon.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {put,del} from '@vercel/blob';
import {composeHealth,composeDaily,composeInstagramHealth,toInstagram,DAILY_FEEDS,type DailyFeed,type SiteDay} from './compose.js';
import {alreadyPosted} from './threads.js';
import {alreadyPostedInstagram} from './instagram.js';
import {loadPlanned,type Account} from './planned.js';
import {quizFromMorning,quizFromCaution,quizFromIngredient,quizFromCheongyak,quizFromJiwon,type Quiz} from '../reels/src/quiz.js';
import {BRANDS,type Brand} from '../reels/src/brand.js';

export type Slot = 'morning' | 'forenoon' | 'noon' | 'afternoon' | 'evening' | 'night';
type Post = {id:string;text:string;timestamp:string};
type Fetcher = typeof fetch;
const SLOTS: Slot[] = ['morning','forenoon','noon','afternoon','evening','night'];
const head = (text:string) => text.split('\n')[0].trim();
const kstDay = (iso:string) => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso));

// The first line each health slot's post had on each platform, rebuilt from that day's feed (fallback when no prepared post exists).
type Heads = {threads:string|null;instagram:string|null};
export function expectedHeads(feed: DailyFeed, date: string): Record<'morning'|'noon'|'evening',Heads> & Partial<Record<Slot,Heads>> {
  const drug = {date, item: feed.morning};
  const noon = composeDaily(feed,date,'health-noon'), evening = composeDaily(feed,date,'health-evening');
  const morningThreads = composeHealth(drug,date), morningIg = composeInstagramHealth(drug,date);
  const text = (post: {text:string}|string|null) => post ? head(typeof post === 'string' ? post : post.text) : null;
  return {
    morning: {threads: text(morningThreads), instagram: text(morningIg)},
    noon: {threads: text(noon), instagram: noon ? text(toInstagram(noon,feed.noon.pageUrl)) : null},
    evening: {threads: text(evening), instagram: evening ? text(toInstagram(evening,feed.evening.pageUrl)) : null},
  };
}

// Posts from that KST day whose first line matches a slot (manual re-runs of the same slot are added together).
export function matchPosts(posts: Post[], heads: Partial<Record<Slot,string|null>>, date: string): Record<Slot,string[]> {
  const out = Object.fromEntries(SLOTS.map(s => [s,[] as string[]])) as Record<Slot,string[]>;
  for (const post of posts) {
    if (kstDay(post.timestamp) !== date) continue;
    const slot = SLOTS.find(s => heads[s] && head(post.text) === heads[s]);
    if (slot) out[slot].push(post.id);
  }
  return out;
}

export function quizFor(feed: unknown, slot: Slot, account: Account = 'health'): Quiz | null {
  if (account !== 'health') { const post = (feed as SiteDay)[slot]; return post ? (account === 'cheongyak' ? quizFromCheongyak : quizFromJiwon)(post) : null; }
  const f = feed as DailyFeed;
  if (slot === 'morning' || slot === 'forenoon' || slot === 'night') { const item = f[slot]; return item ? quizFromMorning(item) : null; }
  if (slot === 'noon' || slot === 'afternoon') { const item = f[slot]; return item ? quizFromCaution(item) : null; }
  return quizFromIngredient(f.evening);
}
const pageOf = (feed: unknown, slot: Slot) => ((feed as Record<string,{pageUrl?:string}|null|undefined>)[slot]?.pageUrl) ?? '';

// Most viewed slot that can become a quiz (holiday evenings, audience lists cannot); ties and an all-zero day go to the earlier slot.
// rank 2 = the runner-up (the 12:30 reel), so the two reels of one day never come from the same post; null when there is no runner-up.
export function choose(views: Partial<Record<Slot,number>>, feed: unknown, account: Account = 'health', rank = 1): {slot:Slot;quiz:Quiz} | null {
  const usable: {slot:Slot;quiz:Quiz}[] = [];
  for (const slot of [...SLOTS].sort((a,b) => (views[b] ?? 0) - (views[a] ?? 0))) { const quiz = quizFor(feed,slot,account); if (quiz) usable.push({slot,quiz}); }
  return usable[rank - 1] ?? null;
}

// The hook leads (Instagram shows ~125 characters before "more"); one call to action, five hashtags at most.
export function reelCaption(quiz: Quiz, pageUrl: string, brand: Brand = BRANDS.health) {
  const hook = `🎬 ${quiz.lines.join(' ')} 2초 안에 맞혀 보세요!`;
  return {
    threads: [hook, '', brand.save, brand.basis, pageUrl, brand.tags].join('\n'),
    instagram: [hook, '', brand.save, brand.basis, brand.pointer, '', brand.igTags].join('\n'),
  };
}

async function list(url: string, token: string, field: 'text'|'caption', fetcher: Fetcher): Promise<Post[]> {
  const res = await fetcher(url, {headers:{Authorization:`Bearer ${token}`}});
  if (!res.ok) throw new Error(`게시물 목록 HTTP ${res.status}`);
  const json = await res.json() as {data?:Record<string,unknown>[]};
  return (json.data ?? []).filter(x => x.media_type !== 'VIDEO' && x.media_type !== 'REELS' && typeof x.id === 'string')
    .map(x => ({id:String(x.id), text:String(x[field] ?? ''), timestamp:String(x.timestamp ?? '')}));
}
async function views(url: string, token: string, fetcher: Fetcher): Promise<number> {
  const res = await fetcher(url, {headers:{Authorization:`Bearer ${token}`}});
  if (!res.ok) return 0;
  const json = await res.json() as {data?:{name?:string;values?:{value?:number}[]}[]};
  return Number(json.data?.find(x => x.name === 'views')?.values?.[0]?.value ?? 0) || 0;
}

const threadsBase = 'https://graph.threads.net/v1.0', igBase = 'https://graph.instagram.com/v23.0';
const pause = (ms:number) => new Promise(r => setTimeout(r, ms));
async function call(url: string, token: string, params: Record<string,string>, fetcher: Fetcher): Promise<string> {
  const res = await fetcher(url, {method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params)});
  const json = await res.json().catch(() => ({})) as {id?:unknown;error?:{message?:string}};
  if (!res.ok || typeof json.id !== 'string') throw new Error(`HTTP ${res.status} ${json.error?.message ?? ''}`);
  return json.id;
}
// Video containers take minutes to process; poll up to ~10 minutes.
async function waitFinished(url: string, token: string, fetcher: Fetcher) {
  for (let i = 0; i < 60; i++) {
    const res = await fetcher(url, {headers:{Authorization:`Bearer ${token}`}});
    const json = await res.json().catch(() => ({})) as {status?:string;status_code?:string;error_message?:string};
    const status = json.status ?? json.status_code;
    if (status === 'FINISHED') return;
    if (status === 'ERROR' || status === 'EXPIRED') throw new Error(`영상 처리 실패: ${json.error_message ?? status}`);
    await pause(10000);
  }
  throw new Error('영상 처리 시간 초과');
}
export async function publishThreadsVideo(text: string, videoUrl: string, userId: string, token: string, fetcher: Fetcher = fetch) {
  const id = await call(`${threadsBase}/${encodeURIComponent(userId)}/threads`, token, {media_type:'VIDEO',video_url:videoUrl,text}, fetcher);
  await waitFinished(`${threadsBase}/${encodeURIComponent(id)}?fields=status,error_message`, token, fetcher);
  return call(`${threadsBase}/${encodeURIComponent(userId)}/threads_publish`, token, {creation_id:id}, fetcher);
}
export async function publishInstagramReel(caption: string, videoUrl: string, userId: string, token: string, fetcher: Fetcher = fetch) {
  const id = await call(`${igBase}/${encodeURIComponent(userId)}/media`, token, {media_type:'REELS',video_url:videoUrl,caption,share_to_feed:'true'}, fetcher);
  await waitFinished(`${igBase}/${encodeURIComponent(id)}?fields=status_code`, token, fetcher);
  return call(`${igBase}/${encodeURIComponent(userId)}/media_publish`, token, {creation_id:id}, fetcher);
}

async function pick(date: string, out: string, account: Account, rank = 1) {
  const res = await fetch(`${DAILY_FEEDS[account]}?date=${date}`);
  if (!res.ok) throw new Error(`피드 HTTP ${res.status}`);
  const feed = await res.json() as {date:string};
  if (feed.date !== date) throw new Error(`피드 날짜 ${feed.date} ≠ ${date}`);
  const heads: Partial<Record<Slot,Heads>> = account === 'health' ? expectedHeads(feed as DailyFeed,date) : {};
  // Prepared posts (content/[account/]<date>/<slot>/post.json) are what actually went up, including hand edits; skipped slots never posted.
  for (const slot of SLOTS) {
    const planned = await loadPlanned(process.cwd(),date,slot,account);
    if (planned) heads[slot] = planned.status === 'skip' ? {threads:null,instagram:null} : {threads:planned.threads ? head(planned.threads.text) : null, instagram:planned.instagram ? head(planned.instagram.text) : null};
  }
  const total: Partial<Record<Slot,number>> = {};
  const env = process.env, prefix = account.toUpperCase();
  const platforms = [
    {name:'Threads', token:env[`THREADS_${prefix}_ACCESS_TOKEN`], list:(t:string) => list(`${threadsBase}/me/threads?fields=id,text,timestamp,media_type&limit=40`,t,'text',fetch), views:(id:string,t:string) => views(`${threadsBase}/${id}/insights?metric=views`,t,fetch), key:'threads' as const},
    {name:'Instagram', token:env[`INSTAGRAM_${prefix}_ACCESS_TOKEN`], list:(t:string) => list(`${igBase}/me/media?fields=id,caption,timestamp,media_type&limit=40`,t,'caption',fetch), views:(id:string,t:string) => views(`${igBase}/${id}/insights?metric=views`,t,fetch), key:'instagram' as const},
  ];
  for (const p of platforms) {
    if (!p.token) { console.log(`${p.name}: 계정 설정이 없어 조회수를 건너뜁니다.`); continue; }
    const ids = matchPosts(await p.list(p.token), Object.fromEntries(SLOTS.map(s => [s,heads[s]?.[p.key] ?? null])), date);
    for (const slot of SLOTS) for (const id of ids[slot]) total[slot] = (total[slot] ?? 0) + await p.views(id,p.token);
    console.log(`${p.name}: ${SLOTS.filter(s => ids[s].length).map(s => `${s} ${ids[s].length}개`).join(' · ') || '찾은 글 없음'}`);
  }
  const chosen = choose(total,feed,account,rank);
  if (!chosen) throw new Error(`릴스로 만들 글이 없습니다(${rank}순위).`);
  console.log(`조회수 ${SLOTS.filter(s => s in total).map(s => `${s} ${total[s]}`).join(' · ')} → ${rank}순위 ${chosen.slot} 선택: ${chosen.quiz.lines.join(' ')}`);
  await mkdir(out.replace(/[\\/][^\\/]*$/, '') || '.', {recursive:true});
  await writeFile(out, JSON.stringify({account, date, rank, slot:chosen.slot, views:total, quiz:chosen.quiz, caption:reelCaption(chosen.quiz,pageOf(feed,chosen.slot),BRANDS[account])}, null, 2));
}

async function post(input: string, videoUrl: string): Promise<boolean> {
  const picked = JSON.parse(await readFile(input,'utf8')) as {account?:Account;caption:{threads:string;instagram:string}};
  const env = process.env, prefix = (picked.account ?? 'health').toUpperCase();
  let failed = false;
  const targets = [
    {name:'Threads', user:'me', token:env[`THREADS_${prefix}_ACCESS_TOKEN`], text:picked.caption.threads, dup:alreadyPosted, run:publishThreadsVideo},
    {name:'Instagram', user:env[`INSTAGRAM_${prefix}_USER_ID`], token:env[`INSTAGRAM_${prefix}_ACCESS_TOKEN`], text:picked.caption.instagram, dup:alreadyPostedInstagram, run:publishInstagramReel},
  ];
  for (const t of targets) {
    if (!t.user || !t.token) { console.log(`${t.name}: 계정 설정이 없어 건너뜁니다.`); continue; }
    try {
      if (await t.dup(t.text,t.user,t.token)) { console.log(`${t.name}: 같은 릴스가 이미 있어 건너뜁니다.`); continue; }
      console.log(`${t.name} 릴스 발행 완료: ${await t.run(t.text,videoUrl,t.user,t.token)}`);
    } catch (error) {
      // Like the card job: a publish that errors yet went up is a success.
      await pause(15000);
      if (await t.dup(t.text,t.user,t.token).catch(() => false)) { console.log(`${t.name} 릴스 발행 확인: 오류 응답 뒤 실제로 올라갔습니다.`); continue; }
      failed = true; console.error(`${t.name} 릴스 실패: ${(error as Error).message}`);
    }
  }
  return failed;
}

if (process.argv[1]?.endsWith('reel.ts')) {
  const args = Object.fromEntries(process.argv.slice(3).filter(x => x.startsWith('--')).map(x => [x.slice(2, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
  const yesterday = kstDay(new Date(Date.now() - 86400000).toISOString());
  if (process.argv[2] === 'pick') await pick(args.date || yesterday, args.out || 'reels/out/pick.json', (args.account || 'health') as Account, Number(args.rank) === 2 ? 2 : 1);
  else if (process.argv[2] === 'post') {
    if (process.env.REELS_ENABLED !== '1') { console.log('REELS_ENABLED=1이 아니어서 업로드하지 않았습니다.'); process.exit(0); }
    // The MP4 sits in public Vercel Blob storage only while Threads and Instagram fetch it, then is deleted.
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    if (!token) throw new Error('BLOB_READ_WRITE_TOKEN이 없습니다.');
    const blob = await put(`reels/${Date.now()}.mp4`, await readFile(args.file || 'reels/out/reel.mp4'), {access:'public', token, contentType:'video/mp4', addRandomSuffix:true});
    let failed = true;
    try { failed = await post(args.input || 'reels/out/pick.json', blob.url); }
    finally { await del(blob.url, {token}).catch(() => console.log('임시 영상 삭제 실패(다음 실행에 영향 없음)')); }
    if (failed) process.exit(1);
  } else throw new Error('사용법: tsx src/reel.ts pick [--account=health|cheongyak|jiwon] [--date=YYYY-MM-DD] [--rank=1|2] | post [--file=reels/out/reel.mp4]');
}
