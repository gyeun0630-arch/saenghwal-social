import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { composeDaily, type DailyFeed } from '../src/compose.js';

const feed: DailyFeed = { date: '2026-10-25', morning: { itemSeq: '1', name: '아침약', ingredient: '성분', pageUrl: 'https://example.com/1', cardUrl: 'https://example.com/1.png' }, noon: { itemSeq: '2', name: '점심약', warn: '공식 경고 문장.', mix: '', pageUrl: 'https://example.com/2', cardUrl: 'https://example.com/2.png' }, evening: { type: 'ingredient', title: '성분 하나 알기: 이부프로펜', pageUrl: 'https://example.com/ingredient', cards: ['https://example.com/a.png', 'https://example.com/b.png'], facts: ['제품 5개', '공식 주의 문장.'] } };

test('noon and evening have different hooks, image counts and short captions', () => {
  const noon = composeDaily(feed, feed.date, 'health-noon')!;
  const evening = composeDaily(feed, feed.date, 'health-evening')!;
  assert.equal(noon.images.length, 1);
  assert.equal(evening.images.length, 2);
  assert.match(noon.text, /점심약, 이건 꼭 조심하세요/);
  assert.match(evening.text, /이부프로펜, 어떤 약에 들어 있을까/);
  assert.ok([...noon.text].length <= 250 && [...evening.text].length <= 250);
  assert.equal(composeDaily(feed, '2026-10-26', 'health-noon'), null);
});

test('holiday evening uses holiday hook and one card', () => {
  const holiday = { ...feed, evening: { type: 'holiday' as const, title: '휴일 약국', pageUrl: 'https://example.com', cards: ['https://example.com/h.png'], facts: ['응급 상황은 119'] } };
  const post = composeDaily(holiday, feed.date, 'health-evening')!;
  assert.equal(post.images.length, 1);
  assert.match(post.text, /휴일에 문 연 약국/);
  assert.match(post.text, /119/);
});
