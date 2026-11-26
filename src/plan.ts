// Prepares each day's five posts ahead of time for evening review:
//   content/[cheongyak|jiwon/]<date>/<slot>/post.json → what the scheduled job uploads (committed)
//   ../생활건강·생활청약·생활지원_업로드예약/<date>/… → phone-friendly preview (card JPGs + captions) in OneDrive
// Usage: npm run plan -- [--account=health|cheongyak|jiwon] [--from=YYYY-MM-DD] [--days=7] [--force=true]
import {mkdir,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {SLOTS,REEL_SLOTS,INSTAGRAM_SLOTS,contentDir,contentPath,isEmptyPlanned,type Account,type PlannedPost} from './planned.js';
import {composeSlot,DAILY_FEEDS} from './compose.js';

const ACCOUNTS: Record<Account,{name:string;preview:string}> = {
  health: {name:'생활건강',preview:'생활건강_업로드예약'},
  cheongyak: {name:'생활청약',preview:'생활청약_업로드예약'},
  jiwon: {name:'생활지원',preview:'생활지원_업로드예약'},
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
    const {threads,instagram} = composeSlot(account,feed,date,slot);
    const t = tidy(threads);
    // Only the 12:00 and 19:00 cards go to Instagram too; the rest are Threads only.
    return {date,slot,time,title:t?.text.split('\n')[0].replace(/^\S+\s/,'') ?? '(만들 수 없음)',status:'ready',threads:t,instagram:INSTAGRAM_SLOTS.includes(slot) ? tidy(instagram) : null};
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

// Quiz reels kept for that day by the reel job (content/reels/<date>/<account>[-1230].mp4|json), posted at 12:30 and 20:00.
type ReelSlot = typeof REEL_SLOTS[number];
const reelPath = (date:string,r:ReelSlot) => join(root,'content','reels',date,`${account}${r.suffix}`);
async function writeReelPreview(date:string,r:ReelSlot) {
  const base = reelPath(date,r);
  if (!existsSync(`${base}.mp4`) || !existsSync(`${base}.json`)) return;
  const reel = JSON.parse(await readFile(`${base}.json`,'utf8')) as {caption:{threads:string;instagram:string}};
  const dir = join(preview,`${date}(${weekday(date)})`,r.folder);
  await mkdir(dir,{recursive:true});
  await writeFile(join(dir,'릴스.mp4'),await readFile(`${base}.mp4`));
  await writeFile(join(dir,'글_Threads.txt'),reel.caption.threads);
  await writeFile(join(dir,'글_인스타.txt'),reel.caption.instagram);
}

async function writeSchedule() {
  const dir = contentDir(root,account);
  const dates = existsSync(dir) ? (await readdir(dir)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort() : [];
  const rows:string[] = [];
  for (const date of dates.filter(d => d >= kst(new Date()))) for (const {slot,time} of SLOTS) {
    const file = contentPath(root,date,slot,account);
    if (!existsSync(file)) continue;
    const p = JSON.parse(await readFile(file,'utf8')) as PlannedPost;
    rows.push(`| ${date}(${weekday(date)}) | ${time} | ${p.title} | ${p.status === 'skip' || !p.threads ? '⏸ 안 올림' : '✅ 예약'} | ${p.threads ? 'O' : '-'} | ${p.instagram && INSTAGRAM_SLOTS.includes(slot) ? 'O' : '-'} |`);
    // The 12:30 reel sits after the 12:00 card and the 20:00 reel after the 19:00 card (12:30 reels start 2026-11-24).
    const reel = REEL_SLOTS.find(r => r.key === (time === '12:00' ? 'midday' : time === '19:00' ? 'evening' : ''));
    if (reel && date >= (reel.key === 'midday' ? '2026-11-24' : '2026-11-02')) {
      const base = reelPath(date,reel);
      rows.push(`| ${date}(${weekday(date)}) | ${reel.time} | 🎬 ${existsSync(`${base}.json`) ? (JSON.parse(await readFile(`${base}.json`,'utf8')) as {quiz:{lines:string[]}}).quiz.lines.join(' ') : '퀴즈 릴스 (전날 저녁 8시에 만들어짐)'} | ${existsSync(`${base}.mp4`) ? '✅ 예약' : '⏳ 만드는 중'} | O | O |`);
    }
  }
  await mkdir(preview,{recursive:true});
  await writeFile(join(preview,'일정표.md'),[
    `# ${cfg.name} 업로드 일정표`,'',
    '날짜 폴더 안에 시간대별 카드 이미지와 글, 그리고 낮 12시 30분·저녁 8시 퀴즈 릴스(릴스_12시30분, 릴스_20시 폴더)가 있어요. 인스타에는 12시·19시 카드와 릴스 두 개만 올라가고, 나머지 카드는 Threads에만 올라가요. 릴스는 전날 저녁 8시에 만들어져요. 고칠 게 있으면 Claude에게 "26일 점심 빼줘", "27일 아침 첫 줄 바꿔줘"처럼 말하면 돼요.','',
    '| 날짜 | 시간 | 내용 | 상태 | Threads | 인스타 |','|---|---|---|---|---|---|',...rows,'',
  ].join('\n'));
}

const from = args.from ?? addDays(kst(new Date()),1), days = Number(args.days ?? 7);
const empty:string[] = [];
for (let i = 0; i < days; i++) {
  const date = addDays(from,i);
  const res = await fetch(`${DAILY_FEEDS[account]}?date=${date}`);
  if (!res.ok) { console.log(`${date}: 피드 HTTP ${res.status} — 건너뜀`); continue; }
  const feed = await res.json();
  for (const r of REEL_SLOTS) await writeReelPreview(date,r);
  for (const post of build(feed,date)) {
    const file = contentPath(root,date,post.slot,account);
    // An existing post may carry the user's edits or a skip; keep it unless --force=true. An empty one ('(만들 수 없음)') has nothing to keep, so it is remade.
    const kept = existsSync(file) ? JSON.parse(await readFile(file,'utf8')) as PlannedPost : null;
    if (kept && !isEmptyPlanned(kept) && args.force !== 'true') { await writePreview(kept); continue; }
    if (isEmptyPlanned(post)) empty.push(`${date} ${post.time}`);
    await mkdir(join(file,'..'),{recursive:true});
    await writeFile(file,JSON.stringify(post,null,2)+'\n');
    await writePreview(post);
    console.log(`${cfg.name} ${date} ${post.time} ${post.title}`);
  }
}
await writeSchedule();
// Empty slots are skipped on Threads unless the live feed has the item by then; the sweep fails on 2+ in a row today/tomorrow.
console.log(empty.length ? `⚠ ${cfg.name} 빈 슬롯 ${empty.length}개(사이트에 아직 자료 없음): ${empty.join(', ')}` : `${cfg.name} 빈 슬롯 0개`);
