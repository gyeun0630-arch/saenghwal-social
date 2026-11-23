// Same reel as a YouTube Short, after Instagram: refresh token → access token → resumable videos.insert (1 unit of the 100/day upload bucket).
// Skips quietly until the YouTube secrets exist; content/reels/<day>/<name>.youtube.json records the videoId so a reel never goes up twice.
import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {dirname} from 'node:path';
import type {Account} from './planned.js';

type Picked = {account?:Account;quiz:{lines:string[]};caption:{threads:string;instagram:string}};
type Fetcher = typeof fetch;
export type Privacy = 'unlisted' | 'public' | 'private';
const clean = (s: string) => s.replace(/[<>]/g, ''); // YouTube rejects < and > in titles and descriptions
export const AI_NOTICE = '※ 영상 속 목소리는 AI 합성 음성입니다.';

// Title ≤ 100 characters ending in #Shorts; the description reuses the Threads caption (it carries the site link) plus the AI voice notice.
export function youtubeMeta(picked: Picked, privacy: Privacy = 'unlisted') {
  const tag = ' #Shorts', quiz = clean(picked.quiz.lines.join(' '));
  return {
    snippet: {
      title: [...quiz].slice(0, 100 - tag.length).join('').trim() + tag,
      description: clean([picked.caption.threads, '', AI_NOTICE, '#Shorts'].join('\n')),
      categoryId: '27', // Education
      defaultLanguage: 'ko',
    },
    status: {privacyStatus: privacy, selfDeclaredMadeForKids: false, containsSyntheticMedia: true},
  };
}

export async function accessToken(clientId: string, clientSecret: string, refreshToken: string, fetcher: Fetcher = fetch) {
  const res = await fetcher('https://oauth2.googleapis.com/token', {method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({client_id:clientId, client_secret:clientSecret, refresh_token:refreshToken, grant_type:'refresh_token'})});
  const json = await res.json().catch(() => ({})) as {access_token?:string;error?:string};
  if (!res.ok || !json.access_token) throw new Error(`유튜브 토큰 갱신 실패: HTTP ${res.status} ${json.error ?? ''}`);
  return json.access_token;
}

export async function uploadShort(video: Uint8Array, meta: ReturnType<typeof youtubeMeta>, token: string, fetcher: Fetcher = fetch) {
  const start = await fetcher('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {method:'POST',
    headers:{Authorization:`Bearer ${token}`, 'Content-Type':'application/json; charset=UTF-8', 'X-Upload-Content-Type':'video/mp4', 'X-Upload-Content-Length':String(video.byteLength)},
    body:JSON.stringify(meta)});
  const session = start.headers.get('location');
  if (!start.ok || !session) throw new Error(`유튜브 업로드 시작 실패: HTTP ${start.status} ${await start.text().catch(() => '')}`);
  // shortcut: one PUT for the whole file (reels are a few MB); switch to chunked resume if uploads start timing out.
  const res = await fetcher(session, {method:'PUT', headers:{'Content-Type':'video/mp4'}, body:new Uint8Array(video)});
  const json = await res.json().catch(() => ({})) as {id?:string;error?:{message?:string}};
  if (!res.ok || !json.id) throw new Error(`유튜브 업로드 실패: HTTP ${res.status} ${json.error?.message ?? ''}`);
  return json.id;
}

if (process.argv[1]?.endsWith('youtube.ts')) {
  const args = Object.fromEntries(process.argv.slice(3).filter(x => x.startsWith('--')).map(x => [x.slice(2, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
  if (process.argv[2] !== 'upload' || !args.input || !args.file || !args.record) throw new Error('사용법: tsx src/youtube.ts upload --input=<reel>.json --file=<reel>.mp4 --record=<reel>.youtube.json');
  const env = process.env;
  const picked = JSON.parse(await readFile(args.input,'utf8')) as Picked;
  const prefix = (picked.account ?? 'health').toUpperCase();
  const refresh = env[`YOUTUBE_${prefix}_REFRESH_TOKEN`];
  const privacy = (['public','private'].includes(env.YOUTUBE_PRIVACY ?? '') ? env.YOUTUBE_PRIVACY : 'unlisted') as Privacy;
  if (env.REELS_ENABLED !== '1') console.log('REELS_ENABLED=1이 아니어서 유튜브에 올리지 않았습니다.');
  else if (!env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET || !refresh) console.log('유튜브: 계정 설정이 없어 건너뜁니다.');
  else if (await access(args.record).then(() => true, () => false)) console.log(`유튜브: 이미 올린 영상이라 건너뜁니다 (${args.record}).`);
  else {
    const id = await uploadShort(await readFile(args.file), youtubeMeta(picked, privacy), await accessToken(env.YOUTUBE_CLIENT_ID, env.YOUTUBE_CLIENT_SECRET, refresh));
    await mkdir(dirname(args.record), {recursive:true});
    await writeFile(args.record, JSON.stringify({videoId:id, url:`https://youtube.com/shorts/${id}`, privacy, uploadedAt:new Date().toISOString()}, null, 2) + '\n');
    console.log(`유튜브 쇼츠 업로드 완료: https://youtube.com/shorts/${id} (${privacy})`);
  }
}
