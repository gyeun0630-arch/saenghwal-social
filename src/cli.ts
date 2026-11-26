import {composeSlot,DAILY_FEEDS,toInstagram,composeCheongyak,composeJiwon,composeYakguk,composeHealth,composeDaily,composeInstagramHealth,type DailyFeed,type Kind,type CheongyakFeed,type JiwonFeed,type YakgukFeed,type DrugFeed} from './compose.js';
import {publish,alreadyPosted} from './threads.js';
import {publishInstagram,alreadyPostedInstagram} from './instagram.js';
import {loadPlanned,isEmptyPlanned,postsToInstagram,SLOTS,type Account} from './planned.js';
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {pickCoupang,addCoupang,parseLinks} from './coupang.js';
const feeds: Record<Kind,string> = {'cheongyak-weekly':'https://cheongyak.saenghwal.kr/feed/this-week.json','jiwon-deadlines':'https://jiwon.saenghwal.kr/feed/deadlines.json','yakguk-holiday':'https://health.saenghwal.kr/feed/holidays.json','health-daily':'https://health.saenghwal.kr/feed/drug-of-day.json','ig-health-daily':'https://health.saenghwal.kr/feed/drug-of-day.json',...Object.fromEntries((['health','cheongyak','jiwon'] as const).flatMap(a => SLOTS.filter(s => a !== 'health' || s.slot !== 'morning').map(s => [`${a}-${s.slot}`,DAILY_FEEDS[a]])))} as Record<Kind,string>;
const action = process.argv[2];
const kind = process.argv.slice(3).find(x => x.startsWith('--kind='))?.slice(7) as Kind | undefined;
if ((action !== 'draft' && action !== 'post') || !kind || !(kind in feeds)) throw new Error('사용법: npm run draft|post -- --kind=<kind>');
if (action === 'post' && process.env.POST_ENABLED !== '1') { console.log('POST_ENABLED=1이 아니어서 발행하지 않았습니다.'); process.exit(0); }
// POST_DATE (manual runs only) re-posts a missed prepared post from an earlier day.
const today = /^\d{4}-\d{2}-\d{2}$/.test(process.env.POST_DATE ?? '') ? process.env.POST_DATE! : new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
type Target = {name:string;prefix:string;post:{text:string;images:string[]}|null;ig:boolean};
// A daily slot with nothing to post is a failure (red run, sweep e-mail), not a quiet success; weekly/holiday kinds may legitimately have nothing.
const nothing: () => never = () => {
  if (kind !== 'health-daily' && !SLOTS.some(s => kind!.endsWith(`-${s.slot}`))) { console.log('게시할 항목이 없습니다.'); process.exit(0); }
  console.error('실패: 이 시간대에 올릴 글이 없습니다(예약 파일·사이트 피드 모두 비어 있음).'); process.exit(1);
};

// A post prepared by `npm run plan` (reviewed the evening before) wins over the live feed.
const slot = kind === 'health-daily' ? 'morning' : SLOTS.find(s => kind.endsWith(`-${s.slot}`))?.slot;
const account: Account = kind.startsWith('cheongyak-') ? 'cheongyak' : kind.startsWith('jiwon-') ? 'jiwon' : 'health';
const prefix = account.toUpperCase();
const loaded = slot ? await loadPlanned(resolve(import.meta.dirname,'..'),today,slot,account) : null;
// An empty prepared slot carries no edits to keep: build it from the live feed, which may have the data by now.
if (isEmptyPlanned(loaded)) console.log(`예약 파일이 비어 있어(만들 수 없음) 사이트 피드로 다시 만듭니다: ${account} ${today} ${slot}`);
const planned = isEmptyPlanned(loaded) ? null : loaded;
if (planned?.status === 'skip') { console.log('예약 파일에서 "안 올림"으로 표시되어 건너뜁니다.'); process.exit(0); }
if (planned) console.log(`예약 파일 사용: ${account} ${today} ${slot}`);
const targets: Target[] = planned ? [{name:'Threads',prefix:`THREADS_${prefix}`,post:planned.threads,ig:false},{name:'Instagram',prefix:`INSTAGRAM_${prefix}`,post:planned.instagram,ig:true}] : await fromFeed();

async function fromFeed(): Promise<Target[]> {
  const response = await fetch(feeds[kind!]);
  if (!response.ok) throw new Error(`피드 HTTP ${response.status}`);
  const data: unknown = await response.json();
  // Every slot except the original three health ones is built from /feed/daily.json the same way `npm run plan` builds it.
  if (account !== 'health' || slot === 'forenoon' || slot === 'afternoon' || slot === 'night') {
    const pair = composeSlot(account,data,today,slot!);
    if (!pair.threads) nothing();
    return [{name:'Threads',prefix:`THREADS_${prefix}`,post:pair.threads,ig:false},{name:'Instagram',prefix:`INSTAGRAM_${prefix}`,post:pair.instagram,ig:true}];
  }
  if (!data || typeof data !== 'object' || (kind === 'health-daily' || kind === 'ig-health-daily' ? !('item' in data) : kind === 'health-noon' || kind === 'health-evening' ? !('noon' in data) || !('evening' in data) : !('items' in data) || !Array.isArray(data.items))) throw new Error('피드 형식 오류');
  const post = kind === 'cheongyak-weekly' ? composeCheongyak(data as CheongyakFeed) : kind === 'jiwon-deadlines' ? composeJiwon(data as JiwonFeed) : kind === 'yakguk-holiday' ? composeYakguk(data as YakgukFeed,today) : kind === 'health-noon' || kind === 'health-evening' ? composeDaily(data as DailyFeed,today,kind) : kind === 'ig-health-daily' ? composeInstagramHealth(data as DrugFeed,today) : composeHealth(data as DrugFeed,today);
  if (!post) nothing();
  const payload = typeof post === 'string' ? {text:post,images:[]} : post;
  // Health slots post to Threads and Instagram together; each platform has its own duplicate guard and failure.
  if (kind === 'ig-health-daily') return [{name:'Instagram',prefix:'INSTAGRAM_HEALTH',post:payload,ig:true}];
  if (!kind!.startsWith('health-')) return [{name:'Threads',prefix:'THREADS',post:payload,ig:false}];
  const ig = kind === 'health-daily' ? composeInstagramHealth(data as DrugFeed,today) : toInstagram(payload,(kind === 'health-noon' ? (data as DailyFeed).noon : (data as DailyFeed).evening).pageUrl);
  return [{name:'Threads',prefix:'THREADS_HEALTH',post:payload,ig:false},{name:'Instagram',prefix:'INSTAGRAM_HEALTH',post:ig,ig:true}];
}

// 쿠팡 링크: COUPANG_ENABLED=1이고 생활청약·생활지원 Threads 글이며, 그날 고른 한 개 글일 때만. 실패해도 원래 글은 그대로 올린다.
const thread = targets.find(t => !t.ig);
if (process.env.COUPANG_ENABLED === '1' && account !== 'health' && slot && thread?.post) {
  try {
    const root = resolve(import.meta.dirname,'..');
    let feed: unknown;
    const day = [];
    for (const s of SLOTS) {
      const p = await loadPlanned(root,today,s.slot,account);
      if (!p) feed ??= await fetch(`${DAILY_FEEDS[account]}?date=${today}`).then(r => r.json());
      day.push({slot:s.slot,text:p ? (p.status === 'skip' ? null : p.threads?.text ?? null) : composeSlot(account,feed,today,s.slot).threads?.text ?? null});
    }
    const pick = pickCoupang(account,day,today,parseLinks(await readFile(resolve(root,'coupang_links.csv'),'utf8')));
    const text = pick?.slot === slot ? addCoupang(thread.post.text,pick.link) : null;
    if (text) { thread.post = {...thread.post,text}; console.log(`쿠팡 링크 첨부: ${pick!.link.id}`); }
  } catch (error) { console.log(`쿠팡 링크 건너뜀: ${(error as Error).message}`); }
}

if (action === 'draft') for (const t of targets) console.log(`--- ${t.name}\n${t.post ? [t.post.text,...t.post.images].join('\n') : '(없음)'}`);
else {
  let failed = false;
  // Render every card once first: a cold card route can take longer than Threads waits when it fetches the image.
  await Promise.all([...new Set(targets.flatMap(t => t.post?.images ?? []))].map(url => fetch(url,{signal:AbortSignal.timeout(60000)}).then(r => r.arrayBuffer(),() => null)));
  for (const t of targets) {
    if (process.env.POST_ONLY && t.name.toLowerCase() !== process.env.POST_ONLY.toLowerCase()) continue;
    if (t.ig && !postsToInstagram(slot,process.env.POST_ONLY)) { console.log('Instagram: 이 시간대는 Threads에만 올려 건너뜁니다.'); continue; }
    // Threads posts as the token's own account ("me"), so a mistyped user-id secret cannot break posting.
    const token = process.env[`${t.prefix}_ACCESS_TOKEN`] ?? '', userId = t.ig ? process.env[`${t.prefix}_USER_ID`] ?? '' : token && 'me';
    if (!t.post) { console.log(`${t.name}: 올릴 형식이 없어 건너뜁니다.`); continue; }
    if (!userId || !token) { console.log(`${t.name}: 계정 설정이 없어 발행하지 않았습니다.`); continue; }
    try {
      // Name the account in the log so a token pasted into the wrong secret shows up at once.
      const who = await fetch(t.ig ? `https://graph.instagram.com/v23.0/me?fields=username` : 'https://graph.threads.net/v1.0/me?fields=username',{headers:{Authorization:`Bearer ${token}`}}).then(r => r.json() as Promise<{username?:string}>,() => ({} as {username?:string}));
      console.log(`${t.name} 계정: @${who.username ?? '?'}`);
      if (await (t.ig ? alreadyPostedInstagram : alreadyPosted)(t.post.text,userId,token)) { console.log(`${t.name}: 오늘 같은 글이 이미 있어 건너뜁니다.`); continue; }
      const id = t.ig ? await publishInstagram(t.post,userId,token) : await publish(t.post,userId,token);
      console.log(`${t.name} 발행 완료: ${id}`);
    } catch (error) {
      // Both platforms sometimes publish yet answer with an error (Instagram 403 is common): look again before calling it a failure.
      await new Promise(resolve => setTimeout(resolve, 15000));
      if (await (t.ig ? alreadyPostedInstagram : alreadyPosted)(t.post.text,userId,token).catch(() => false)) { console.log(`${t.name} 발행 확인: 오류 응답(${(error as Error).message.slice(0, 80)})이 왔지만 실제로 올라갔습니다.`); continue; }
      failed = true; console.error(`${t.name} 실패: ${(error as Error).message}`);
    }
  }
  if (failed) process.exit(1);
}
