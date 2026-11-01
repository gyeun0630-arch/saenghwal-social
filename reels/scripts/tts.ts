import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const STYLE='빠른 템포의 밝은 한국어 숏폼 퀴즈 진행자처럼, 친구에게 말하듯 자연스럽고 리듬감 있게, 말 속도는 빠르게 읽어 주세요. 질문은 궁금하게, 정답은 힘 있게';
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const wav=(pcm:Buffer,rate=24000)=>{const h=Buffer.alloc(44);h.write('RIFF',0);h.writeUInt32LE(36+pcm.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*2,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40);return Buffer.concat([h,pcm]);};
// Gemini TTS, whole script in ONE request (free tier allows 10/day; one flowing read also sounds natural).
async function gemini(text:string,key:string):Promise<Buffer> {
  for (let attempt=0;;attempt++) {
    const res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent',{method:'POST',headers:{'x-goog-api-key':key,'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:process.env.TTS_VOICE||'Kore'}}}}})});
    if (res.status===429&&attempt<2) { await pause(30000); continue; }
    if (!res.ok) throw new Error(`Gemini TTS HTTP ${res.status}: ${(await res.text()).slice(0,200)}`);
    const data=(await res.json() as {candidates:{content:{parts:{inlineData:{data:string}}[]}}[]}).candidates[0].content.parts[0].inlineData.data;
    return Buffer.from(data,'base64');
  }
}
// Trim leading/trailing silence (keeps 80 ms of air on each side).
export function trim(pcm:Buffer,rate=24000):Buffer {
  const win=rate/50,count=Math.floor(pcm.length/2/win);
  const loud=(w:number)=>{let sum=0;for(let k=0;k<win;k++){const v=pcm.readInt16LE((w*win+k)*2);sum+=v*v;}return Math.sqrt(sum/win)>=600;};
  let a=0,b=count-1; while(a<count&&!loud(a))a++; while(b>a&&!loud(b))b--;
  return pcm.subarray(Math.max(0,a-4)*win*2,Math.min(count,b+5)*win*2);
}
// Split 16-bit PCM at the n-1 longest pauses (20 ms RMS windows); falls back to null when the read has too few pauses.
export function splitAtPauses(pcm:Buffer,n:number,rate=24000):Buffer[]|null {
  const win=rate/50,count=Math.floor(pcm.length/2/win),quiet:boolean[]=[];
  for (let w=0;w<count;w++) { let sum=0; for (let k=0;k<win;k++) { const v=pcm.readInt16LE((w*win+k)*2); sum+=v*v; } quiet.push(Math.sqrt(sum/win)<600); }
  const runs:{start:number;end:number}[]=[];
  for (let w=0;w<count;) { if (!quiet[w]) { w++; continue; } const start=w; while (w<count&&quiet[w]) w++; if (start>0&&w<count&&w-start>=12) runs.push({start,end:w}); }
  if (runs.length<n-1) return null;
  const cuts=runs.sort((x,y)=>(y.end-y.start)-(x.end-x.start)).slice(0,n-1).sort((x,y)=>x.start-y.start).map(r=>Math.floor((r.start+r.end)/2)*win*2);
  const edges=[0,...cuts,pcm.length];
  return edges.slice(0,-1).map((e,i)=>pcm.subarray(e,edges[i+1]));
}
// Google Cloud Text-to-Speech fallback (Chirp3-HD).
async function cloud(text:string,key:string):Promise<Buffer> {
  const res=await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({input:{text},voice:{languageCode:'ko-KR',name:'ko-KR-Chirp3-HD-Kore'},audioConfig:{audioEncoding:'LINEAR16',sampleRateHertz:24000,speakingRate:1.1}})});
  if (!res.ok) throw new Error(`TTS HTTP ${res.status}: ${(await res.text()).slice(0,200)}`);
  return Buffer.from(((await res.json()) as {audioContent:string}).audioContent,'base64');
}
// Writes public/voice/<i>.wav (24 kHz mono 16-bit) and returns each clip's length in seconds.
export async function synthesize(lines:string[],dir:string,keys:{gemini?:string;cloud?:string}):Promise<number[]> {
  await mkdir(dir,{recursive:true});
  let clips:Buffer[]|null=null;
  if (keys.gemini) {
    // Over the daily free limit (or any Gemini error) the reel still goes out with Cloud TTS.
    try {
      const pcm=await gemini(`${STYLE}. 아래 문장들을 순서대로 읽고, 문장과 문장 사이에는 반 박자씩 확실히 쉬어 주세요.\n${lines.join('\n')}`,keys.gemini);
      clips=splitAtPauses(pcm,lines.length)?.map(c=>wav(trim(c)))??null;
      // One more Gemini read when the first ran the lines together (only then falls back, if Cloud TTS is configured).
      if (!clips) clips=splitAtPauses(await gemini(`${STYLE}. 아래 문장들을 순서대로 읽고, 문장 사이에는 꼭 한 박자씩 쉬어 주세요.\n${lines.join('\n')}`,keys.gemini),lines.length)?.map(c=>wav(trim(c)))??null;
      if (!clips) console.warn('Gemini read had too few pauses; using Cloud TTS clips');
    } catch (error) { if (!keys.cloud) throw error; console.warn(`${(error as Error).message.slice(0,120)}; using Cloud TTS clips`); }
  }
  if (!clips) { if (!keys.cloud) throw new Error('Gemini 목소리를 만들지 못했습니다(하루 무료 10회 초과일 수 있음). 오늘 릴스는 건너뜁니다.'); clips=[]; for (const text of lines) clips.push(await cloud(text,keys.cloud)); }
  const out:number[]=[];
  for (const [i,audio] of clips.entries()) { await writeFile(join(dir,`${i}.wav`),audio); out.push((audio.length-44)/(24000*2)); }
  return out;
}
