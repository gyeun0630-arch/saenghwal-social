import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {parseLinks,pickCoupang,addCoupang,DISCLOSURE} from '../src/coupang.js';

const links = parseLinks(readFileSync(new URL('../coupang_links.csv', import.meta.url), 'utf8'));
const post = (hook: string, facts: string[]) => [`💰 ${hook}`, ...facts.map(f => `✔ ${f}`), '정부24 공공서비스 정보 기준 · 최종 확인은 정부24·소관기관', 'https://jiwon.saenghwal.kr/a', '#지원금 #생활지원'].join('\n');
const day = (texts: (string | null)[]) => (['morning', 'noon', 'afternoon', 'evening', 'night'] as const).map((slot, i) => ({slot, text: texts[i] ?? null}));

test('csv: only active link.coupang.com rows', () => {
  assert.equal(links.length, 10);
  assert.equal(parseLinks('id,account,topic,label,url,channel_id,created,active\nx,jiwon,육아,a,https://evil.com/a,c,d,1\ny,jiwon,육아,a,https://link.coupang.com/a/abc,c,d,0').length, 0);
});

test('topic match picks one post a day; no match means no link', () => {
  const baby = post('임신·출산이라면 꼭 볼 지원금 8가지', ['첫만남이용권']);
  const pick = pickCoupang('jiwon', day([post('청년이라면 꼭 볼 지원금 8가지', ['월세']), baby, baby]), '2026-11-27', links)!;
  assert.equal(pick.slot, 'noon'); // only the first matching post, never the second
  assert.equal(pick.link.account, 'jiwon');
  assert.equal(pickCoupang('jiwon', day([post('청년이라면 꼭 볼 지원금 8가지', ['월세']), post('어르신이라면 꼭 볼 지원금 8가지', ['기초연금'])]), '2026-11-27', links), null);
  assert.equal(pickCoupang('jiwon', day([post('제주 청년 이사비 지원', ['이사비'])]), '2026-11-27', links), null); // 이사 is a 청약 topic
});

test('cheongyak: 입주자모집 is not a move-in topic, 입주 예정 is; links rotate by day', () => {
  const cy = (fact: string) => post('시흥하중지구 A1블록 추가입주자모집공고, 청약 일정 한눈에 보기', [fact]);
  assert.equal(pickCoupang('cheongyak', day([cy('공급: 300세대')]), '2026-11-27', links), null);
  const ids = ['2026-11-27', '2026-11-28', '2026-11-29'].map(d => pickCoupang('cheongyak', day([cy('입주 예정: 2028-03')]), d, links)!.link.id);
  assert.equal(new Set(ids).size, 3);
  assert.ok(ids.every(id => id.startsWith('cy-')));
});

test('health never gets a link', () => {
  assert.equal(pickCoupang('health', day([post('임신 중 먹어도 되는 약', ['육아'])]), '2026-11-27', links), null);
});

test('disclosure first, link last, within 500 chars, no click bait', () => {
  const long = post('영유아·아동이라면 꼭 볼 지원금 8가지', Array.from({length: 8}, (_, i) => `아동 지원 ${i} `.repeat(6)));
  const pick = pickCoupang('jiwon', day([long]), '2026-11-27', links)!;
  const text = addCoupang(long, pick.link)!;
  const lines = text.split('\n');
  assert.equal(lines[0], DISCLOSURE);
  assert.equal(lines[1], long.split('\n')[0]);
  assert.equal(lines.at(-1), `함께 준비하면 좋은 것: ${pick.link.label} ${pick.link.url}`);
  assert.ok([...text].length <= 500);
  assert.ok(text.includes('https://jiwon.saenghwal.kr/a'));
  assert.doesNotMatch(text, /눌러|클릭/);
});
