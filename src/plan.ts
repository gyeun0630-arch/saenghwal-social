// Prepares each day's five posts ahead of time for evening review:
//   content/[cheongyak|jiwon/]<date>/<slot>/post.json → what the scheduled job uploads (committed)
//   ../생활건강·생활청약·생활지원_업로드예약/<date>/… → phone-friendly preview (card JPGs + captions) in OneDrive
// Usage: npm run plan -- [--account=health|cheongyak|jiwon] [--from=YYYY-MM-DD] [--days=7] [--force=true]
import {mkdir,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {SLOTS,contentDir,contentPath,type Account,type PlannedPost} from './planned.js';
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

// Quiz reel kept for that day by the reel job (content/reels/<date>/<account>.mp4|json), posted at 20:00.
const REEL_TIME = '20:00', REEL_FOLDER = '릴스_20시';
const reelPath = (date:string) => join(root,'content','reels',date,account);
async function writeReelPreview(date:string) {
  const base = reelPath(date);
  if (!existsSync(`${base}.mp4`) || !existsSync(`${base}.json`)) return;
  const reel = JSON.parse(await readFile(`${base}.json`,'utf8')) as {caption:{threads:string;instagram:string}};
  const dir = join(preview,`${date}(${weekday(date)})`,REEL_FOLDER);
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
    rows.push(`| ${date}(${weekday(date)}) | ${time} | ${p.title} | ${p.status === 'skip' || !p.threads ? '⏸ 안 올림' : '✅ 예약'} | ${p.threads ? 'O' : '-'} | ${p.instagram ? 'O' : '-'} |`);
    if (time === '19:00' && date >= '2026-11-02') rows.push(`| ${date}(${weekday(date)}) | ${REEL_TIME} | 🎬 ${existsSync(`${reelPath(date)}.json`) ? (JSON.parse(await readFile(`${reelPath(date)}.json`,'utf8')) as {quiz:{lines:string[]}}).quiz.lines.join(' ') : '퀴즈 릴스 (전날 저녁 8시에 만들어짐)'} | ${existsSync(`${reelPath(date)}.mp4`) ? '✅ 예약' : '⏳ 만드는 중'} | O | O |`);
  }
  await mkdir(preview,{recursive:true});
  await writeFile(join(preview,'일정표.md'),[
    `# ${cfg.name} 업로드 일정표`,'',
    '날짜 폴더 안에 시간대별 카드 이미지와 글, 그리고 저녁 8시 퀴즈 릴스(릴스_20시 폴더)가 있어요. 릴스는 전날 저녁 8시에 만들어져요. 고칠 게 있으면 Claude에게 "26일 점심 빼줘", "27일 아침 첫 줄 바꿔줘"처럼 말하면 돼요.','',
    '| 날짜 | 시간 | 내용 | 상태 | Threads | 인스타 |','|---|---|---|---|---|---|',...rows,'',
  ].join('\n'));
}

const from = args.from ?? addDays(kst(new Date()),1), days = Number(args.days ?? 7);
for (let i = 0; i < days; i++) {
  const date = addDays(from,i);
  const res = await fetch(`${DAILY_FEEDS[account]}?date=${date}`);
  if (!res.ok) { console.log(`${date}: 피드 HTTP ${res.status} — 건너뜀`); continue; }
  const feed = await res.json();
  await writeReelPreview(date);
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
