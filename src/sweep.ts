// Hourly safety net: re-runs every slot of today (KST) whose time passed at least 70 minutes ago (reels: 130, as they take longer). The post job skips
// whatever is already on Threads/Instagram (same first line within 20 hours), so only missing posts go up.
// Fails (GitHub emails the owner) only when a post is still missing on the second sweep after its first try.
import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {SLOTS,type Account} from './planned.js';

const now = new Date(Date.now() + 9 * 3600000), today = now.toISOString().slice(0,10), minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
const at = (time:string) => Number(time.slice(0,2)) * 60 + Number(time.slice(3));
const run = (args:string[]) => { try { console.log(execFileSync('npx',['tsx',...args],{encoding:'utf8',stdio:['ignore','pipe','pipe'],shell:process.platform === 'win32'}).trim()); return true; } catch (error) { const e = error as {stdout?:string;stderr?:string}; console.log(`${e.stdout ?? ''}${e.stderr ?? ''}`.trim()); return false; } };
let stillMissing = false;
// wait: minutes after the slot before the sweep touches it, so a late-starting scheduled run is never doubled.
const check = (label:string, time:string, args:string[], wait = 70) => {
  const late = minutes - at(time);
  if (late < wait) return;
  console.log(`\n== ${label} (${time}, ${late}분 지남)`);
  if (!run(args) && late >= wait + 80) stillMissing = true;
};
for (const account of ['health','cheongyak','jiwon'] as Account[]) {
  for (const {slot,time} of SLOTS) check(`${account} ${slot}`, time, ['src/cli.ts','post',`--kind=${account === 'health' && slot === 'morning' ? 'health-daily' : `${account}-${slot}`}`]);
  // The 20:00 quiz reel kept for today (content/reels/<day>/<account>); its post step skips a reel that is already up.
  const kept = `content/reels/${today}/${account}`;
  if (process.env.REELS_ENABLED === '1' && existsSync(`${kept}.mp4`)) check(`${account} reel`, '20:00', ['src/reel.ts','post',`--input=${kept}.json`,`--file=${kept}.mp4`], 130);
}
if (stillMissing) { console.error('\n2시간 반이 지나도 올라가지 않은 글이 있습니다. 위 로그를 확인해 주세요.'); process.exit(1); }
