import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {youtubeMeta,AI_NOTICE} from '../src/youtube.js';
const picked = JSON.parse(readFileSync(new URL('../content/reels/2026-11-24/health.json', import.meta.url),'utf8'));
test('Short metadata: title ≤100 with #Shorts, link + AI notice, not for kids, unlisted by default',()=>{
  const m=youtubeMeta(picked);
  assert.ok(m.snippet.title.endsWith(' #Shorts'));assert.ok([...m.snippet.title].length<=100);
  assert.ok(m.snippet.description.includes('https://health.saenghwal.kr/'));assert.ok(m.snippet.description.includes(AI_NOTICE));
  assert.deepEqual(m.status,{privacyStatus:'unlisted',selfDeclaredMadeForKids:false,containsSyntheticMedia:true});
  const long=youtubeMeta({...picked,quiz:{lines:['<가나>'.repeat(60)]}},'public');
  assert.equal([...long.snippet.title].length,100);assert.ok(!/[<>]/.test(long.snippet.title));assert.equal(long.status.privacyStatus,'public');
});
