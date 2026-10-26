import type {Slot} from './planned.js';
type SlotKind = `${'health' | 'cheongyak' | 'jiwon'}-${'morning' | 'forenoon' | 'noon' | 'afternoon' | 'evening' | 'night'}`;
export type Kind = 'cheongyak-weekly' | 'jiwon-deadlines' | 'yakguk-holiday' | 'health-daily' | 'ig-health-daily' | Exclude<SlotKind, 'health-morning'>;
type Caution = { itemSeq: string; name: string; warn: string; mix: string; se?: string; pageUrl: string; cardUrl: string; cards?: string[] };
// forenoon·afternoon·night arrived with six posts a day (older feeds have only the first three).
export type DailyFeed = { date: string; morning: NonNullable<DrugFeed['item']>; forenoon?: NonNullable<DrugFeed['item']>; noon: Caution; afternoon?: Caution; evening: { type: 'ingredient' | 'holiday'; title: string; pageUrl: string; cards: string[]; facts: string[] }; night?: NonNullable<DrugFeed['item']> };
export function composeDaily(feed: DailyFeed, today: string, kind: 'health-noon' | 'health-evening'): { text: string; images: string[] } | null {
  if (feed.date !== today) return null;
  const noon = kind === 'health-noon';
  const item = noon ? feed.noon : feed.evening;
  if (!item || !validUrl(item.pageUrl)) return null;
  // Threads gets the exact Instagram JPEG cards (4-card carousels; older single cards fall back to cardUrl).
  const images = (noon ? (feed.noon.cards?.length ? feed.noon.cards : [feed.noon.cardUrl]) : feed.evening.cards).map(jpg);
  if (!images.length || images.some(url => !validUrl(url))) return null;
  // Information-first like the morning post: emoji hook, full official sentences (already trimmed at sentence/clause ends, never "…").
  const ingredientName = feed.evening.title.replace(/^성분 하나 알기:\s*/, '');
  const hook = noon ? `⚠️ ${feed.noon.name.split('(')[0].trim()}, 이건 꼭 조심하세요` : feed.evening.type === 'holiday' ? '💊 휴일에 문 연 약국, 바로 찾기' : `💊 ${ingredientName}, 어떤 약에 들어 있을까?`;
  const [count, warning, products] = feed.evening.facts;
  const facts = noon ? [feed.noon.warn && `⚠ 주의: ${feed.noon.warn}`, feed.noon.mix && `🚫 같이 먹으면 안 돼요: ${feed.noon.mix}`, feed.noon.se && `💡 이럴 땐 멈추세요: ${feed.noon.se}`]
    : feed.evening.type === 'holiday' ? ['✔ 지역별 휴일 약국·응급실을 한 번에 볼 수 있어요', '⚠ 방문 전 전화로 영업 여부를 꼭 확인하세요', '🚑 응급 상황은 119']
    : [count && `✔ ${count.replace(`${ingredientName} 성분을 포함한 제품`, '이 성분이 든 약:')}`, products && `✔ 대표 제품: ${products}`, warning && `⚠ 공통 주의: ${warning}`];
  const source = noon || feed.evening.type === 'ingredient' ? '식약처 공식 자료 기준 · 복용 전 약사와 상의' : '공공데이터포털 약국·응급실 자료 기준';
  const tags = noon ? '#약정보 #약주의 #생활건강' : feed.evening.type === 'holiday' ? '#휴일약국 #응급실 #생활건강' : '#약성분 #약정보 #생활건강';
  const text = fitLines(hook, facts, [source, item.pageUrl, tags]);
  if (!text) return null;
  return { text, images };
}
export type DrugFeed = { date: string; item: { itemSeq: string; name: string; ingredient: string; hook?: string; when?: string; how?: string; warn?: string; mix?: string; pageUrl: string; cardUrl: string; cards?: string[]; cardsJpg?: string[]; affiliate?: Affiliate; prescription?: boolean } | null };
export function composeInstagramHealth(feed: DrugFeed, today: string): {text:string;images:string[]} | null {
  const item = feed.item;
  const thread = composeHealth(feed, today);
  if (!item || !thread || !item.cardsJpg?.length || item.cardsJpg.length > 10 || item.cardsJpg.some(url => !validUrl(url))) return null;
  const lines = thread.text.split('\n');
  const body = lines.slice(0, lines.findIndex(line => line.includes(item.pageUrl)) - 1).filter(line => !line.startsWith('성분 '));
  return { text: [...body, '', '💊 저장해 두고 필요할 때 꺼내 보세요', '📍 더 많은 약 정보·문 연 약국: 프로필 링크', ['#약정보', '#상비약', '#건강정보', '#오늘의약', '#생활건강', ...(item.ingredient && item.ingredient !== '-' ? [`#${item.ingredient.replace(/[^가-힣A-Za-z0-9]/g, '')}`] : [])].join(' ')].join('\n'), images: item.cardsJpg };
}
export type Affiliate = { url: string; prescription?: boolean };
export const affiliateDisclosure = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
export type CheongyakFeed = { weekStart: string; weekEnd: string; items: { name: string; region: string; receiptStart: string; receiptEnd: string; winnerDate: string; url: string }[] };
export type JiwonFeed = { items: { name: string; agency: string; deadline: string; deadlineText: string; url: string }[] };
export type YakgukFeed = { items: { date: string; name: string; url: string }[] };
const note = '공공데이터 기준·최종 확인은 원 기관';
const validUrl = (url: string) => /^https:\/\/[^\s]+$/.test(url);
export function composeHealth(feed: DrugFeed, today: string, affiliate?: Affiliate, coupangEnabled = false): {text:string;images:string[]} | null {
  const item = feed.item;
  if (feed.date !== today || !item || !validUrl(item.pageUrl) || !item.name?.trim()) return null;
  const images = (item.cardsJpg?.length ? item.cardsJpg : item.cards ?? []).filter(validUrl);
  if (!images.length && validUrl(item.cardUrl)) images.push(item.cardUrl);
  if (!images.length || images.length > 20) return null;
  // Hook, then the official sentences in full (the feed trims at sentence/clause ends, never "…").
  const name = item.name.split('(')[0].trim();
  const use = (item.when ?? '').replace(/^이 약은\s*/, '').replace(/에 사용합니다\.?$/, '').trim();
  const facts = [use && `✔ 이럴 때: ${use}`, item.how && `✔ 이렇게: ${item.how}`, item.warn && `⚠ 주의: ${item.warn}`, item.mix && `🚫 같이 먹으면 안 돼요: ${item.mix}`];
  const topical = /(크림|연고|겔|파스|플라스타|카타플라스마|스프레이|점안|거즈|패치)/.test(item.name);
  const ingredient = item.ingredient?.trim() && item.ingredient.trim() !== '-' ? [`성분 ${item.ingredient.trim()}`] : [];
  const head = item.hook?.trim() ? `💊 ${item.hook.trim()}` : `💊 ${name}, 언제·어떻게 ${topical ? '쓸까' : '먹을까'}?`;
  const tail = ['식약처 공식 자료 기준 · 복용 전 약사와 상의', item.pageUrl];
  const link = affiliate ?? item.affiliate;
  if (coupangEnabled && link && item.prescription === false && !link.prescription && validUrl(link.url) && link.url !== item.pageUrl) tail.push(link.url, affiliateDisclosure);
  tail.push('#약정보 #생활건강');
  const text = fitLines([head, ...ingredient].join('\n'), facts, tail);
  return text ? {text,images} : null;
}
// Threads allows 500 characters: drop whole fact lines (longest first) until it fits; a post with no facts left is skipped.
function fitLines(head: string, facts: (string | false | undefined)[], tail: string[]): string | null {
  const kept = facts.filter((x): x is string => !!x);
  if (!kept.length) kept.push('👉 자세한 내용은 사진에서 확인하세요');
  const build = () => [head, ...kept, ...tail].join('\n');
  while ([...build()].length > 500 && kept.length > 1) kept.splice(kept.findIndex(x => x.length === Math.max(...kept.map(k => k.length))), 1);
  return kept.length && [...build()].length <= 500 ? build() : null;
}
// The legacy single holiday card (/card/holiday/<date>) has no JPEG route; the 4-card one (/card/holiday/<date>/<n>) does.
const singleHoliday = (url: string) => /\/card(-jpg)?\/holiday\/[^/]+$/.test(url);
const jpg = (url: string) => singleHoliday(url) ? url : url.replace('/card/', '/card-jpg/');
function finish(head: string, lines: string[], url: string, tag: string): string | null {
  if (!validUrl(url)) return null;
  let body = `${head}\n${lines.join('\n')}\n${note}\n${url}\n${tag}`;
  while ([...body].length > 500 && lines.length > 1) {
    lines.pop();
    body = `${head}\n${lines.join('\n')}\n${note}\n${url}\n${tag}`;
  }
  return [...body].length <= 500 ? body : null;
}
export function composeCheongyak(feed: CheongyakFeed): string | null {
  const items = feed.items.filter(x => validUrl(x.url));
  if (!items.length) return null;
  return finish(`이번 주 청약 접수 (${feed.weekStart}~${feed.weekEnd})`, items.slice(0, 5).map(x => `• ${x.name} (${x.region}) ${x.receiptStart}~${x.receiptEnd}`), items[0].url, '#청약');
}
export function composeJiwon(feed: JiwonFeed): string | null {
  const items = feed.items.filter(x => validUrl(x.url));
  if (!items.length) return null;
  return finish('신청 마감이 가까운 지원 사업입니다.', items.slice(0, 5).map(x => `• ${x.name} (${x.agency}) ${x.deadline} 마감`), items[0].url, '#지원사업');
}
export function composeYakguk(feed: YakgukFeed, today: string): string | null {
  const target = new Date(`${today}T00:00:00+09:00`);
  target.setUTCDate(target.getUTCDate() + 2);
  const date = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(target);
  const item = feed.items.find(x => x.date === date && validUrl(x.url));
  if (!item) return null;
  return finish(`${item.name}(${item.date})이 이틀 뒤입니다.`, ['휴일에 약국이 필요하면 방문 전 운영 여부를 확인해 주세요.'], item.url, '#휴일약국');
}
// Instagram twin of a Threads post: links aren't clickable there, so the URL line becomes a profile-link pointer,
// and PNG cards switch to their JPEG routes (Instagram accepts JPEG only). Holiday cards have no JPEG route → null.
export type InstagramWording = { pointer: string; save: string; tags: string };
const HEALTH_IG: InstagramWording = { pointer: '📍 더 많은 약 정보·문 연 약국: 프로필 링크', save: '💊 저장해 두고 필요할 때 꺼내 보세요', tags: '#건강정보 #상비약' };
export function toInstagram(post: {text:string;images:string[]}, pageUrl: string, wording: InstagramWording = HEALTH_IG): {text:string;images:string[]} | null {
  const images = post.images.map(url => url.replace('/card/', '/card-jpg/'));
  if (!images.length || images.length > 10 || images.some(url => !url.includes('/card-jpg/') || singleHoliday(url))) return null;
  const lines = post.text.split('\n').map(line => line === pageUrl ? wording.pointer : line);
  const tags = lines.pop() ?? '';
  return { text: [...lines, '', wording.save, `${tags} ${wording.tags}`].join('\n'), images };
}

// 생활청약 / 생활지원: each site's /feed/daily.json?date= already picks the day's three posts from public data.
export type SitePost = { title: string; hook: string; facts: string[]; pageUrl: string; cards: string[]; cardsJpg: string[] };
export type SiteDay = { date: string } & Partial<Record<Slot, SitePost | null>>;
export type SiteAccount = 'cheongyak' | 'jiwon';
const BRANDS: Record<SiteAccount, { emoji: string; source: string; tags: string; ig: InstagramWording }> = {
  cheongyak: { emoji: '🏠', source: '청약홈 공공데이터 기준 · 최종 확인은 모집공고문', tags: '#청약 #아파트청약 #청약일정 #생활청약', ig: { pointer: '📍 전국 청약 일정·당첨 발표: 프로필 링크', save: '🏠 저장해 두고 청약 일정 놓치지 마세요', tags: '#부동산 #청약정보' } },
  jiwon: { emoji: '💰', source: '정부24 공공서비스 정보 기준 · 최종 확인은 정부24·소관기관', tags: '#지원금 #정부지원금 #복지 #생활지원', ig: { pointer: '📍 내게 맞는 지원금 찾기: 프로필 링크', save: '💰 저장해 두고 신청 기한 놓치지 마세요', tags: '#정부지원 #혜택' } },
};
export function composeSiteDaily(account: SiteAccount, feed: SiteDay, date: string, slot: Slot): { threads: {text:string;images:string[]}; instagram: {text:string;images:string[]}|null } | null {
  const item = feed.date === date ? feed[slot] ?? null : null, brand = BRANDS[account];
  if (!item || !validUrl(item.pageUrl) || !item.cardsJpg.length || item.cardsJpg.some(url => !validUrl(url))) return null;
  const text = fitLines(`${brand.emoji} ${item.hook}`, item.facts.map(f => `✔ ${f}`), [brand.source, item.pageUrl, brand.tags]);
  if (!text) return null;
  const threads = { text, images: item.cardsJpg };
  return { threads, instagram: toInstagram(threads, item.pageUrl, brand.ig) };
}

export const DAILY_FEEDS = { health: 'https://health.saenghwal.kr/feed/daily.json', cheongyak: 'https://cheongyak.saenghwal.kr/feed/daily.json', jiwon: 'https://jiwon.saenghwal.kr/feed/daily.json' } as const;
// One slot of one account from that account's /feed/daily.json?date= (shared by `npm run plan` and the post job's fallback).
export type Pair = { threads: {text:string;images:string[]}|null; instagram: {text:string;images:string[]}|null };
export function composeSlot(account: 'health' | SiteAccount, feed: unknown, date: string, slot: Slot): Pair {
  if (account !== 'health') return composeSiteDaily(account, feed as SiteDay, date, slot) ?? { threads: null, instagram: null };
  const f = feed as DailyFeed;
  if (slot === 'morning' || slot === 'forenoon' || slot === 'night') {
    const item = f[slot] ?? null;
    return { threads: composeHealth({ date, item }, date), instagram: composeInstagramHealth({ date, item }, date) };
  }
  if (slot === 'evening') { const threads = composeDaily(f, date, 'health-evening'); return { threads, instagram: threads && toInstagram(threads, f.evening.pageUrl) }; }
  // Caution posts (noon, afternoon) share one composer.
  const caution = slot === 'noon' ? f.noon : f.afternoon;
  if (!caution) return { threads: null, instagram: null };
  const threads = composeDaily({ ...f, noon: caution }, date, 'health-noon');
  return { threads, instagram: threads && toInstagram(threads, caution.pageUrl) };
}
