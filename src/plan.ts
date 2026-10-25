// Prepares each day's three posts ahead of time for evening review:
//   content/[cheongyak|jiwon/]<date>/<slot>/post.json → what the scheduled job uploads (committed)
//   ../생활건강·생활청약·생활지원_업로드예약/<date>/… → phone-friendly preview (card JPGs + captions) in OneDrive
// Usage: npm run plan -- [--account=health|cheongyak|jiwon] [--from=YYYY-MM-DD] [--days=7] [--force=true]
import {mkdir,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {SLOTS,contentDir,contentPath,type Account,type PlannedPost} from './planned.js';
import {composeHealth,composeInstagramHealth,composeDaily,composeSiteDaily,toInstagram,type DailyFeed,type SiteDay} from './compose.js';

type Pair = {threads:{text:string;images:string[]}|null;instagram:{text:string;images:string[]}|null};
const ACCOUNTS: Record<Account,{name:string;feed:string;preview:string;build:(feed:unknown,date:string,slot:PlannedPost['slot'])=>Pair}> = {
  health: {name:'생활건강',feed:'https://health.saenghwal.kr/feed/daily.json',preview:'생활건강_업로드예약',build:(f,date,slot) => {
    const feed = f as DailyFeed;
    if (slot === 'morning') return {threads:composeHealth({date,item:feed.morning},date),instagram:composeInstagramHealth({date,item:feed.morning},date)};
    const threads = composeDaily(feed,date,slot === 'noon' ? 'health-noon' : 'health-evening');
    return {threads,instagram:threads && toInstagram(threads,(slot === 'noon' ? feed.noon : feed.evening).pageUrl)};
  }},
  cheongyak: {name:'생활청약',feed:'https://cheongyak.saenghwal.kr/feed/daily.json',preview:'생활청약_업로드예약',build:(f,date,slot) => composeSiteDaily('cheongyak',f as SiteDay,date,slot) ?? {threads:null,instagram:null}},
  jiwon: {name:'생활지원',feed:'https://jiwon.saenghwal.kr/feed/daily.json',preview:'생활지원_업로드예약',build:(f,date,slot) => composeSiteDaily('jiwon',f as SiteDay,date,slot) ?? {threads:null,instagram:null}},
};

const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
const account = (args.account ?? 'health') as Account;
if (!(account in ACCOUNTS)) throw new Error(`--account는 ${Object.keys(ACCOUNTS).join(' 또는 ')}`);
const cfg = ACCOUNTS[account];
const root = resolve(import.meta.dirname,'..');
const preview = resolve(root,'..',cfg.preview);
const kst = (d:Date) => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const addDays = (date:string,n:number) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
const weekday = (date:string) => '일월화수목금토'[new Date(`${date}T00:00:00Z`).getUTCDay()];

function build(feed:unknown,date:string):PlannedPost[] {
  return SLOTS.map(({slot,time}) => {
    // Official text sometimes carries doubled spaces ("복용할  때").
    const tidy = (p:{text:string;images:string[]}|null) => p && {...p,text:p.text.replace(/[  ]{2,}/g,' ')};
    const {threads,instagram} = cfg.build(feed,date,slot);
    const t = tidy(threads);
    return {date,slot,time,title:t?.text.split('\n')[0].replace(/^\S+\s/,'') ?? '(만들 수 없음)',status:'ready',threads:t,instagram:tidy(instagram)};
  });
}

async function writePreview(post:PlannedPost) {
  const {folder} = SLOTS.find(s => s.slot === post.slot)!;
  const dir = join(preview,`${post.date}(${weekday(post.date)})`,folder);
  await mkdir(dir,{recursive:true});
  for (const name of await readdir(dir)) if (/^카드_\d+\.jpg$/.test(name)) await rm(join(dir,name));
  const images = post.instagram?.images ?? post.threads?.images ?? [];
  for (const [i,url] of images.entries()) {
    const res = await fetch(url);
    if (res.ok) await writeFile(join(dir,`카드_${i+1}.jpg`),Buffer.from(await res.arrayBuffer()));
  }
  await writeFile(join(dir,'글_Threads.txt'),post.threads?.text ?? '(Threads에는 올리지 않음)');
  await writeFile(join(dir,'글_인스타.txt'),post.instagram?.text ?? '(인스타에는 올리지 않음)');
}

async function writeSchedule() {
  const dir = contentDir(root,account);
  const dates = existsSync(dir) ? (await readdir(dir)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort() : [];
  const rows:string[] = [];
  for (const date of dates.filter(d => d >= kst(new Date()))) for (const {slot,time} of SLOTS) {
    const file = contentPath(root,date,slot,account);
    if (!existsSync(file)) continue;
    const p = JSON.parse(await readFile(file,'utf8')) as PlannedPost;
    rows.push(`| ${date}(${weekday(date)}) | ${time} | ${p.title} | ${p.status === 'skip' || !p.threads ? '⏸ 안 올림' : '✅ 예약'} | ${p.threads ? 'O' : '-'} | ${p.instagram ? 'O' : '-'} |`);
  }
  await mkdir(preview,{recursive:true});
  await writeFile(join(preview,'일정표.md'),[
    `# ${cfg.name} 업로드 일정표`,'',
    '날짜 폴더 안에 시간대별 카드 이미지와 글이 있어요. 고칠 게 있으면 Claude에게 "26일 점심 빼줘", "27일 아침 첫 줄 바꿔줘"처럼 말하면 돼요.','',
    '| 날짜 | 시간 | 내용 | 상태 | Threads | 인스타 |','|---|---|---|---|---|---|',...rows,'',
  ].join('\n'));
}

const from = args.from ?? addDays(kst(new Date()),1), days = Number(args.days ?? 7);
for (let i = 0; i < days; i++) {
  const date = addDays(from,i);
  const res = await fetch(`${cfg.feed}?date=${date}`);
  if (!res.ok) { console.log(`${date}: 피드 HTTP ${res.status} — 건너뜀`); continue; }
  const feed = await res.json();
  for (const post of build(feed,date)) {
    const file = contentPath(root,date,post.slot,account);
    // An existing post may carry the user's edits or a skip; keep it unless --force=true.
    if (existsSync(file) && args.force !== 'true') { await writePreview(JSON.parse(await readFile(file,'utf8')) as PlannedPost); continue; }
    await mkdir(join(file,'..'),{recursive:true});
    await writeFile(file,JSON.stringify(post,null,2)+'\n');
    await writePreview(post);
    console.log(`${cfg.name} ${date} ${post.time} ${post.title}`);
  }
}
await writeSchedule();
