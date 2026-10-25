import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publishInstagram } from '../src/instagram.js';
import { composeInstagramHealth, type DrugFeed } from '../src/compose.js';

test('carousel creates children, waits for readiness, then publishes once', async () => {
  const calls: { url: string; body: string }[] = [];
  let next = 0;
  const mock = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const body = String(init?.body ?? '');
    calls.push({ url, body });
    if (url.endsWith('/media')) return Response.json({ id: `c${++next}` });
    if (url.endsWith('/media_publish')) return Response.json({ id: 'published' });
    return Response.json({ status_code: 'FINISHED' });
  }) as typeof fetch;
  const id = await publishInstagram({ text: 'caption', images: ['https://example.com/1.jpg', 'https://example.com/2.jpg'] }, 'ig', 'secret', mock);
  assert.equal(id, 'published');
  assert.equal(calls.filter(x => x.url.endsWith('/media')).length, 3);
  assert.match(calls[4].body, /media_type=CAROUSEL/);
  assert.match(calls[4].body, /children=c1%2Cc2/);
  assert.equal(calls.at(-1)?.body, 'creation_id=c3');
  assert.ok(calls.every(x => !x.url.includes('secret')));
});

test('Instagram draft uses JPEG and omits links', () => {
  const feed: DrugFeed = { date: '2026-10-25', item: { itemSeq: '1', name: '약', ingredient: '성분', hook: '오늘의 약', when: '아침', how: '한 알', warn: '주의', pageUrl: 'https://example.com/drug/1', cardUrl: 'https://example.com/card/1', cardsJpg: ['https://example.com/1.jpg'] } };
  const post = composeInstagramHealth(feed, feed.date);
  assert.deepEqual(post?.images, feed.item?.cardsJpg);
  assert.ok(post?.text.includes('오늘의 약'));
  assert.ok(!post?.text.includes('https://'));
});

test('Instagram twin swaps PNG cards for JPEG and the link for a profile pointer', async () => {
  const { toInstagram } = await import('../src/compose.js');
  const post = toInstagram({ text: '💊 훅\n✔ 사실\nhttps://h.kr/ingredient/a\n#약성분', images: ['https://h.kr/card/ingredient/a/1', 'https://h.kr/card/ingredient/a/2'] }, 'https://h.kr/ingredient/a')!;
  assert.deepEqual(post.images, ['https://h.kr/card-jpg/ingredient/a/1', 'https://h.kr/card-jpg/ingredient/a/2']);
  assert.ok(!post.text.includes('https://') && post.text.includes('프로필 링크') && post.text.endsWith('#약성분 #건강정보 #상비약'));
  assert.equal(toInstagram({ text: 'x\n#t', images: ['https://h.kr/card/holiday/2026-12-25'] }, 'https://h.kr'), null);
});
