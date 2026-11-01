import {bundle} from '@remotion/bundler';
import {getCompositions,renderMedia} from '@remotion/renderer';
import {mkdir,readFile,stat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {quizFromMorning,voiceLines,VOICE_RATE,type Morning,type Quiz} from '../src/quiz';
import {synthesize} from './tts';
import {BRANDS,type ReelAccount} from '../src/brand';
const args=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{const i=x.indexOf('=');return [x.slice(2,i),x.slice(i+1)]}));
const out=args.out??'out/reel.mp4';
// --input=pick.json renders the quiz chosen by the social repo's reel-pick (yesterday's most viewed post); --date renders today's morning item.
// pick.json may name the account (생활청약·생활지원); without it the reel is 생활건강.
let account:ReelAccount='health';
async function loadQuiz():Promise<Quiz> {
  if (args.input) { const pick=JSON.parse(await readFile(resolve(args.input),'utf8')) as {quiz?:Quiz;account?:ReelAccount}; if(!pick.quiz?.lines?.length)throw new Error('Pick file has no quiz'); if(pick.account&&pick.account in BRANDS)account=pick.account; return pick.quiz; }
  const date=args.date;
  if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('Use --date=YYYY-MM-DD or --input=pick.json');
  const response=await fetch('https://health.saenghwal.kr/feed/daily.json');if(!response.ok)throw new Error(`Feed HTTP ${response.status}`);
  const data=await response.json() as {date:string;morning:Morning};
  if(data.date!==date)throw new Error(`Feed date ${data.date} does not match requested ${date}`);
  if(!data.morning?.name)throw new Error('Feed has no morning item');
  return quizFromMorning(data.morning);
}
const quiz=await loadQuiz();
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');const entry=resolve(root,'src/index.ts');const output=resolve(root,out);await mkdir(dirname(output),{recursive:true});
// Narration is optional: Gemini TTS when GEMINI_API_KEY is set, else Google Cloud TTS; with neither the reel has music and effects only.
const keys={gemini:process.env.GEMINI_API_KEY,cloud:process.env.GOOGLE_TTS_API_KEY};
const f=(s:number,pad:number,min:number)=>Math.max(min,Math.ceil(s/VOICE_RATE*30)+pad);
const brand=BRANDS[account];
let inputProps:Record<string,unknown>={quiz,brand};
if (keys.gemini||keys.cloud) {
  // REUSE_VOICE=1 re-renders with the clips already in public/voice (no TTS request).
  const d=process.env.REUSE_VOICE==='1'?await Promise.all(voiceLines(quiz).map(async (_,i)=>((await stat(resolve(root,`public/voice/${i}.wav`))).size-44)/48000)):await synthesize(voiceLines(quiz),resolve(root,'public/voice'),keys);
    inputProps={quiz,brand,voice:true,timing:{hook:f(d[0],4,30),quiz:f(d[1],20,60),answer:f(d[2],6,22),reasons:[f(d[3],8,45)],cta:24}};
}
// Bundle after narration is written so public/voice is included.
const serveUrl=await bundle({entryPoint:entry,publicDir:resolve(root,'public')});
const composition=(await getCompositions(serveUrl,{inputProps})).find(c=>c.id==='Reel');if(!composition)throw new Error('Missing Reel composition');
await renderMedia({composition,serveUrl,codec:'h264',audioCodec:'aac',outputLocation:output,inputProps,crf:20});
const info=await stat(output);console.log(`${output} | ${composition.durationInFrames/composition.fps}s | ${info.size} bytes`);
