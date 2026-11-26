import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {composeCheongyak,composeJiwon,composeYakguk,composeHealth} from '../src/compose.js';
test('empty feeds do not produce posts',()=>{assert.equal(composeCheongyak({weekStart:'2026-10-26',weekEnd:'2026-11-01',items:[]}),null);assert.equal(composeJiwon({items:[]}),null);assert.equal(composeYakguk({items:[]},'2026-10-25'),null);});
test('posts meet text limits and have one link',()=>{const post=composeCheongyak({weekStart:'2026-10-26',weekEnd:'2026-11-01',items:[{name:'가'.repeat(600),region:'서울',receiptStart:'2026-10-26',receiptEnd:'2026-10-30',winnerDate:'2026-11-03',url:'https://example.com/a'}]});assert.equal(post,null);const normal=composeJiwon({items:[{name:'창업지원',agency:'시청',deadline:'2026-10-30',deadlineText:'10월 30일',url:'https://example.com/a'}]})!;assert.ok(normal.length<=500);assert.equal((normal.match(/https:\/\//g)||[]).length,1);assert.match(normal,/공공데이터 기준·최종 확인은 원 기관/);});
test('holiday only two days ahead',()=>{const feed={items:[{date:'2026-10-27',name:'휴일',url:'https://example.com'}]};assert.ok(composeYakguk(feed,'2026-10-25'));assert.equal(composeYakguk(feed,'2026-10-24'),null);});
test('health draft uses feed facts and carousel URLs',()=>{const feed={date:'2026-10-25',item:{itemSeq:'1',name:'약 이름',ingredient:'성분 이름',pageUrl:'https://e.com/page',cardUrl:'https://e.com/cover.png',cards:['https://e.com/1.png','https://e.com/2.png']}};const post=composeHealth(feed,'2026-10-25')!;assert.deepEqual(post.images,feed.item.cards);assert.match(post.text,/성분 성분 이름/);assert.match(post.text,/먹을까\?/);assert.ok([...post.text].length<=300);assert.doesNotMatch(post.text,/쿠팡/);assert.equal(composeHealth(feed,'2026-10-26'),null);});
test('health image fallback and never any coupang',()=>{const feed={date:'2026-10-25',item:{itemSeq:'1',name:'약',ingredient:'성분',pageUrl:'https://e.com/page',cardUrl:'https://e.com/cover.png',prescription:false,affiliate:{url:'https://link.coupang.com/a/x'}}};process.env.COUPANG_ENABLED='1';const post=composeHealth(feed,'2026-10-25')!;delete process.env.COUPANG_ENABLED;assert.deepEqual(post.images,[feed.item.cardUrl]);assert.doesNotMatch(post.text,/쿠팡|coupang|파트너스/);});
test('site morning slot takes the unused forenoon post when the site left morning empty', async () => {
  const {composeSiteDaily} = await import('../src/compose.js');
  const post = {title:'t',hook:'고창 데시앙, 청약 일정',facts:['일반공급: 12월 1일'],pageUrl:'https://cheongyak.saenghwal.kr/apt/1',cards:[],cardsJpg:['https://cheongyak.saenghwal.kr/card-jpg/day/2026-12-02/forenoon/1']};
  const feed = {date:'2026-12-02',morning:null,forenoon:post,noon:null};
  assert.deepEqual(composeSiteDaily('cheongyak',feed,'2026-12-02','morning')?.threads.images,post.cardsJpg);
  assert.equal(composeSiteDaily('cheongyak',feed,'2026-12-02','noon'),null);
});
