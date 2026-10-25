import {composeSiteDaily,type SiteDay,toInstagram,composeCheongyak,composeJiwon,composeYakguk,composeHealth,composeDaily,composeInstagramHealth,type DailyFeed,type Kind,type CheongyakFeed,type JiwonFeed,type YakgukFeed,type DrugFeed} from './compose.js';
import {publish,alreadyPosted} from './threads.js';
import {publishInstagram,alreadyPostedInstagram} from './instagram.js';
import {loadPlanned,type Account,type Slot} from './planned.js';
import {resolve} from 'node:path';
const feeds: Record<Kind,string> = {'cheongyak-weekly':'https://cheongyak.saenghwal.kr/feed/this-week.json','jiwon-deadlines':'https://jiwon.saenghwal.kr/feed/deadlines.json','yakguk-holiday':'https://health.saenghwal.kr/feed/holidays.json','health-daily':'https://health.saenghwal.kr/feed/drug-of-day.json','ig-health-daily':'https://health.saenghwal.kr/feed/drug-of-day.json','health-noon':'https://health.saenghwal.kr/feed/daily.json','health-evening':'https://health.saenghwal.kr/feed/daily.json','cheongyak-morning':'https://cheongyak.saenghwal.kr/feed/daily.json','cheongyak-noon':'https://cheongyak.saenghwal.kr/feed/daily.json','cheongyak-evening':'https://cheongyak.saenghwal.kr/feed/daily.json','jiwon-morning':'https://jiwon.saenghwal.kr/feed/daily.json','jiwon-noon':'https://jiwon.saenghwal.kr/feed/daily.json','jiwon-evening':'https://jiwon.saenghwal.kr/feed/daily.json'};
const action = process.argv[2];
const kind = process.argv.slice(3).find(x => x.startsWith('--kind='))?.slice(7) as Kind | undefined;
if ((action !== 'draft' && action !== 'post') || !kind || !(kind in feeds)) throw new Error('사용법: npm run draft|post -- --kind=<kind>');
if (action === 'post' && process.env.POST_ENABLED !== '1') { console.log('POST_ENABLED=1이 아니어서 발행하지 않았습니다.'); process.exit(0); }
const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
type Target = {name:string;prefix:string;post:{text:string;images:string[]}|null;ig:boolean};

// A post prepared by `npm run plan` (reviewed the evening before) wins over the live feed.
const slots: Partial<Record<Kind,Slot>> = {'health-daily':'morning','health-noon':'noon','health-evening':'evening','cheongyak-morning':'morning','cheongyak-noon':'noon','cheongyak-evening':'evening','jiwon-morning':'morning','jiwon-noon':'noon','jiwon-evening':'evening'};
const slot = slots[kind];
const account: Account = kind.startsWith('cheongyak-') ? 'cheongyak' : kind.startsWith('jiwon-') ? 'jiwon' : 'health';
const prefix = account.toUpperCase();
const planned = slot ? await loadPlanned(resolve(import.meta.dirname,'..'),today,slot,account) : null;
if (planned?.status === 'skip') { console.log('예약 파일에서 "안 올림"으로 표시되어 건너뜁니다.'); process.exit(0); }
if (planned) console.log(`예약 파일 사용: ${account} ${today} ${slot}`);
const targets: Target[] = planned ? [{name:'Threads',prefix:`THREADS_${prefix}`,post:planned.threads,ig:false},{name:'Instagram',prefix:`INSTAGRAM_${prefix}`,post:planned.instagram,ig:true}] : await fromFeed();

async function fromFeed(): Promise<Target[]> {
  const response = await fetch(feeds[kind!]);
  if (!response.ok) throw new Error(`피드 HTTP ${response.status}`);
  const data: unknown = await response.json();
  if (account !== 'health') {
    const pair = composeSiteDaily(account,data as SiteDay,today,slot!);
    if (!pair) { console.log('게시할 항목이 없습니다.'); process.exit(0); }
    return [{name:'Threads',prefix:`THREADS_${prefix}`,post:pair.threads,ig:false},{name:'Instagram',prefix:`INSTAGRAM_${prefix}`,post:pair.instagram,ig:true}];
  }
  if (!data || typeof data !== 'object' || (kind === 'health-daily' || kind === 'ig-health-daily' ? !('item' in data) : kind === 'health-noon' || kind === 'health-evening' ? !('noon' in data) || !('evening' in data) : !('items' in data) || !Array.isArray(data.items))) throw new Error('피드 형식 오류');
  const post = kind === 'cheongyak-weekly' ? composeCheongyak(data as CheongyakFeed) : kind === 'jiwon-deadlines' ? composeJiwon(data as JiwonFeed) : kind === 'yakguk-holiday' ? composeYakguk(data as YakgukFeed,today) : kind === 'health-noon' || kind === 'health-evening' ? composeDaily(data as DailyFeed,today,kind) : kind === 'ig-health-daily' ? composeInstagramHealth(data as DrugFeed,today) : composeHealth(data as DrugFeed,today,undefined,process.env.COUPANG_ENABLED === '1');
  if (!post) { console.log('게시할 항목이 없습니다.'); process.exit(0); }
  const payload = typeof post === 'string' ? {text:post,images:[]} : post;
  // Health slots post to Threads and Instagram together; each platform has its own duplicate guard and failure.
  if (kind === 'ig-health-daily') return [{name:'Instagram',prefix:'INSTAGRAM_HEALTH',post:payload,ig:true}];
  if (!kind!.startsWith('health-')) return [{name:'Threads',prefix:'THREADS',post:payload,ig:false}];
  const ig = kind === 'health-daily' ? composeInstagramHealth(data as DrugFeed,today) : toInstagram(payload,(kind === 'health-noon' ? (data as DailyFeed).noon : (data as DailyFeed).evening).pageUrl);
  return [{name:'Threads',prefix:'THREADS_HEALTH',post:payload,ig:false},{name:'Instagram',prefix:'INSTAGRAM_HEALTH',post:ig,ig:true}];
}

if (action === 'draft') for (const t of targets) console.log(`--- ${t.name}\n${t.post ? [t.post.text,...t.post.images].join('\n') : '(없음)'}`);
else {
  let failed = false;
  for (const t of targets) {
    const userId = process.env[`${t.prefix}_USER_ID`] ?? '', token = process.env[`${t.prefix}_ACCESS_TOKEN`] ?? '';
    if (!t.post) { console.log(`${t.name}: 올릴 형식이 없어 건너뜁니다.`); continue; }
    if (!userId || !token) { console.log(`${t.name}: 계정 설정이 없어 발행하지 않았습니다.`); continue; }
    try {
      if (await (t.ig ? alreadyPostedInstagram : alreadyPosted)(t.post.text,userId,token)) { console.log(`${t.name}: 오늘 같은 글이 이미 있어 건너뜁니다.`); continue; }
      const id = t.ig ? await publishInstagram(t.post,userId,token) : await publish(t.post,userId,token);
      console.log(`${t.name} 발행 완료: ${id}`);
    } catch (error) { failed = true; console.error(`${t.name} 실패: ${(error as Error).message}`); }
  }
  if (failed) process.exit(1);
}
